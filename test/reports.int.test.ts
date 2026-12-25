import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/reports/route'
import { db } from '../src/server/db'

const report = (body: unknown, ip = '1.2.3.4') => POST(new Request('http://localhost/api/reports', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } }))
const good = { placeId: '100', kind: 'closed' }

beforeEach(async () => {
  vi.stubEnv('USAGE_SALT', 'salt')
  await Promise.all([db.usage.deleteMany(), db.place.deleteMany(), db.placeReport.deleteMany()])
  await db.place.create({ data: { contentId: '100', typeId: 39, title: '제주국수', address: '서울', lat: 37.5446, lng: 127.0557, categoryCode: 'FD010100', modifiedTime: '1', lastSeenAt: new Date() } })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

test('장소와 까닭마다 횟수를 세고, 장소 표를 통째로 바꿔도 남는다', async () => {
  const sent = await Promise.all([report(good), report(good, '5.6.7.8'), report({ ...good, kind: 'hours' })])
  expect(sent.map(({ status }) => status)).toEqual([204, 204, 204])
  await db.place.deleteMany()
  expect(await db.placeReport.findMany({ select: { placeId: true, kind: true, count: true }, orderBy: { kind: 'asc' } }))
    .toEqual([{ placeId: '100', kind: 'closed', count: 2 }, { placeId: '100', kind: 'hours', count: 1 }])
})

test('틀린 입력과 팝업, 없는 장소는 남기지 않는다', async () => {
  for (const body of [null, {}, { ...good, kind: 'etc' }, { ...good, placeId: crypto.randomUUID() }, { ...good, placeId: 100 }]) expect((await report(body)).status).toBe(400)
  expect(await db.usage.count()).toBe(0)
  expect((await report({ ...good, placeId: '999' })).status).toBe(404)
  expect(await db.placeReport.count()).toBe(0)
})

test('한 사람은 하루 10번까지', async () => {
  for (let i = 0; i < 10; i += 1) expect((await report(good)).status).toBe(204)
  expect((await report(good)).status).toBe(429)
  expect((await report(good, '5.6.7.8')).status).toBe(204)
})

test('DB가 멈추면 503과 안내를 준다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(db.place, 'count').mockRejectedValue(new Error('연결 끊김'))
  const response = await report(good)
  expect(response.status).toBe(503)
  expect((await response.json()).message).toBe('지금은 알릴 수 없습니다. 잠시 뒤 다시 눌러 주세요.')
})
