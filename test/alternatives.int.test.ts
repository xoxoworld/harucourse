import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/courses/alternatives/route'
import type { CourseRequest } from '../src/lib/course-request'
import { findAlternatives } from '../src/server/alternatives'
import { db } from '../src/server/db'

const row = (contentId: string, title: string, meters = 0, extra: { categoryCode?: string; hoursText?: string } = {}) => ({
  contentId, typeId: 39, title, address: '서울', lat: 37.5446 + meters / 111_195, lng: 127.0557, categoryCode: 'FD010100',
  hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(), ...extra,
})
const cafe = { categoryCode: 'FD050100' }

beforeEach(async () => {
  vi.stubEnv('USAGE_SALT', 'salt')
  await db.usage.deleteMany()
  await db.place.deleteMany()
  await db.place.createMany({
    data: [
      row('1', '식당'), row('2', '지금 카페', 0, cafe), row('3', '다음 식당'),
      row('11', '먼 카페', 300, cafe), row('12', '가까운 카페', 50, cafe), row('13', '중간 카페', 150, cafe), row('14', '더 먼 카페', 450, cafe),
      row('15', '닫은 카페', 10, { ...cafe, hoursText: '18:00~22:00' }), row('16', '너무 먼 카페', 800, cafe), row('17', '다른 식당', 10),
    ],
  })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
const request: CourseRequest = { areaId: 'seongsu', date: tomorrow, start: 720, end: 920, tastes: ['food'], note: '' }
const value = { request, start: 720, places: ['1', '2', '3'].map((placeId) => ({ placeId, stayMinutes: 60 })), index: 1 }

test('취향이 같고 뒤 일정까지 지킬 수 있는 곳을 덜 걷는 순서로 3곳까지 준다', async () => {
  const found = await findAlternatives(value)
  expect(found.map(({ title }) => title)).toEqual(['가까운 카페', '중간 카페', '먼 카페'])
  expect(found[0]).toMatchObject({ placeId: '12', stayMinutes: 60, reason: '', taste: 'cafe', address: '서울' })
})

test('뒤 일정을 끝 시각 밖으로 미는 곳은 주지 않는다', async () => {
  expect((await findAlternatives({ ...value, request: { ...request, end: 910 } })).map(({ title }) => title)).toEqual(['가까운 카페', '중간 카페'])
})

test('다른 자리의 장소가 사라졌으면 빼고 찾는다', async () => {
  await db.place.update({ where: { contentId: '3' }, data: { gone: true } })
  expect((await findAlternatives(value)).map(({ title }) => title)).toEqual(['가까운 카페', '중간 카페', '먼 카페'])
})

// API는 30분 단위 시각만 받는다.
const body = { ...value, request: { ...request, end: 930 } }
const post = (body: unknown, ip = '1.2.3.4') =>
  POST(new Request('http://localhost/api/courses/alternatives', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } }))

test('API: 코스 만들기 횟수를 쓰지 않고, 40번을 넘으면 장소를 읽지 않고 막는다', async () => {
  const response = await post(body)
  expect(response.status).toBe(200)
  expect((await response.json()).places).toHaveLength(3)
  const usage = await db.usage.findMany()
  expect(usage).toMatchObject([{ key: expect.stringMatching(/^swap:[0-9a-f]{64}$/), count: 1 }])
  await db.usage.updateMany({ data: { count: 40 } })
  const find = vi.spyOn(db.place, 'findMany')
  const blocked = await post(body)
  expect(blocked.status).toBe(429)
  expect(await blocked.json()).toEqual({ message: '오늘 다른 곳을 찾을 수 있는 횟수를 모두 썼습니다.' })
  expect(find).not.toHaveBeenCalled()
  expect((await post(body, '5.6.7.8')).status).toBe(200)
})

test('API: 잘못된 요청은 400이고 횟수를 쓰지 않는다', async () => {
  expect((await post({ ...body, index: 9 })).status).toBe(400)
  expect(await db.usage.count()).toBe(0)
})

test('API: 소금이 없거나 DB가 멈추면 503', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(db.place, 'findMany').mockRejectedValueOnce(new Error('연결 끊김'))
  expect((await post(body)).status).toBe(503)
  vi.stubEnv('USAGE_SALT', '')
  const response = await post(body)
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ message: '지금은 다른 곳을 찾을 수 없습니다. 잠시 뒤 다시 눌러 주세요.' })
})
