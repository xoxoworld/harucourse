import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/courses/remake/route'
import type { CourseRequest } from '../src/lib/course-request'
import { db } from '../src/server/db'
import type { AskAi } from '../src/server/gemini'
import { makeCourse, remakeCourse } from '../src/server/make-course'

const row = (contentId: string, title: string, extra: { categoryCode?: string; lat?: number } = {}) => ({
  contentId, typeId: 39, title, address: '서울', lat: 37.5446, lng: 127.0557, categoryCode: 'FD010100',
  hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(), ...extra,
})
beforeEach(async () => {
  await db.usage.deleteMany()
  await db.place.deleteMany()
  // 1은 취향도 다르고 1km 밖이다.
  await db.place.createMany({ data: [row('1', '고정 카페', { categoryCode: 'FD050100', lat: 37.5555 }), row('2', '고정 식당'), row('3', '싫은 식당'), row('4', '새 식당')] })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

const now = new Date('2027-01-03T18:00:00Z')
const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1020, tastes: ['food'], note: '' }
const value = { request, keep: [{ placeId: '1', stayMinutes: 45 }, { placeId: '2', stayMinutes: 60 }], avoid: ['3'] }
const options = { ip: '1.2.3.4', now, salt: 'salt', dailyLimit: 50, retryMs: 0 }
const all = vi.fn<AskAi>()
beforeEach(() => {
  all.mockReset().mockImplementation(async ({ input }) =>
    (JSON.parse(input).candidates as { number: number }[]).map(({ number }) => ({ number, stayMinutes: 60, reason: '' })))
})

test('고정한 곳은 취향과 거리에 상관없이 남고, 바꿀 곳은 후보에서 빠진다', async () => {
  const result = await remakeCourse(value, { ...options, ask: all })
  const names = JSON.parse(all.mock.calls[0][0].input).candidates.map(({ name }: { name: string }) => name)
  expect(names.toSorted()).toEqual(['고정 식당', '고정 카페', '새 식당'])
  expect(result).toMatchObject({ ok: true })
  const stops = result.ok ? result.course.stops : []
  expect(stops.map(({ title }) => title).toSorted()).toEqual(['고정 식당', '고정 카페', '새 식당'])
  expect(stops.find(({ placeId }) => placeId === '1')).toSatisfy(({ start, end }) => end - start === 45)
})

test('코스 만들기와 같은 하루 5번을 쓰고, 넘으면 지금 코스를 둔다', async () => {
  for (let i = 0; i < 4; i += 1) await remakeCourse(value, { ...options, ask: all })
  expect((await makeCourse(request, { ...options, ask: all })).source).toBe('ai')
  expect(await remakeCourse(value, { ...options, ask: all })).toEqual({ ok: false, message: '오늘 만들 수 있는 횟수를 모두 썼습니다. 지금 코스를 그대로 둡니다.' })
})

test('AI가 없거나 실패하거나 한도가 차면 예시 코스 대신 지금 코스를 둔다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const unavailable = { ok: false, message: '지금은 AI로 만들 수 없어 지금 코스를 그대로 둡니다.' }
  expect(await remakeCourse(value, { ...options, ask: null })).toEqual(unavailable)
  expect(await remakeCourse(value, { ...options, ask: async () => { throw new Error('실패') } })).toEqual(unavailable)
  expect(await remakeCourse(value, { ...options, ask: all, dailyLimit: 1 })).toEqual({ ok: false, message: '오늘 준비된 AI 사용량이 모두 찼습니다. 지금 코스를 그대로 둡니다.' })
})

test('새로 넣을 곳이 없거나 고정한 곳이 사라졌으면 AI에 묻지 않는다', async () => {
  expect(await remakeCourse({ ...value, avoid: ['3', '4'] }, { ...options, ask: all })).toEqual({ ok: false, message: '조건에 맞는 곳이 적어 지금 코스를 그대로 둡니다.' })
  await db.place.update({ where: { contentId: '1' }, data: { gone: true } })
  expect(await remakeCourse(value, { ...options, ask: all })).toEqual({ ok: false, message: '고정한 곳의 정보가 없어져 지금 코스를 그대로 둡니다.' })
  expect(all).not.toHaveBeenCalled()
})

test('API: 잘못된 요청 400, AI 없음 409, DB 멈춤 503', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubEnv('GEMINI_API_KEY', '')
  const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
  const body = { ...value, request: { ...request, date: tomorrow } }
  const post = (input: unknown) => POST(new Request('http://localhost/api/courses/remake', { method: 'POST', body: JSON.stringify(input) }))
  expect((await post({ ...body, avoid: [] })).status).toBe(400)
  const kept = await post(body)
  expect(kept.status).toBe(409)
  expect((await kept.json()).message).toContain('지금 코스를 그대로 둡니다.')
  vi.stubEnv('GEMINI_API_KEY', 'fake')
  vi.stubEnv('USAGE_SALT', 'salt')
  vi.spyOn(db, '$queryRaw').mockRejectedValue(new Error('연결 끊김'))
  expect((await post(body)).status).toBe(503)
})

test('다시 짤 때 바꾸려던 명소는 다시 끼우지 않는다', async () => {
  const museum = { typeId: 14, categoryCode: 'VE070100' }
  await db.place.createMany({ data: [{ ...row('5', '싫은 미술관'), ...museum }, { ...row('6', '새 미술관'), ...museum }] })
  const result = await remakeCourse({ ...value, request: { ...request, end: 1320 }, avoid: ['3', '5'] }, { ...options, ask: all })
  const titles = result.ok ? result.course.stops.map(({ title }) => title) : []
  expect(titles).toContain('새 미술관')
  expect(titles).not.toContain('싫은 미술관')
})
