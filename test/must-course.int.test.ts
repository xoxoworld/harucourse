import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/courses/route'
import { GET } from '../src/app/api/places/[area]/route'
import type { CourseRequest } from '../src/lib/course-request'
import { db } from '../src/server/db'
import type { AskAi } from '../src/server/gemini'
import { makeCourseWith } from '../src/server/make-course'

const row = (contentId: string, title: string, extra: object = {}) => ({
  contentId, typeId: 39, title, address: `서울 ${title}`, lat: 37.5446, lng: 127.0557, categoryCode: 'FD010100',
  hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(), ...extra,
})
beforeEach(async () => {
  await db.usage.deleteMany()
  await db.place.deleteMany()
  await db.place.createMany({
    data: [
      row('1', '카페', { categoryCode: 'FD050100', lat: 37.546 }), row('2', '월요일에 쉼', { restText: '매주 월요일' }),
      row('3', '식당'), row('4', '다른 식당'), row('5', '홍대', { lat: 37.5568, lng: 126.9237 }), row('6', '사라짐', { gone: true }),
    ],
  })
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 900, tastes: ['food'], note: '' } // 월요일
const options = { ip: '1.2.3.4', now: new Date('2027-01-03T18:00:00Z'), salt: 'salt', dailyLimit: 50, retryMs: 0 }
const answer = (...numbers: number[]) => vi.fn<AskAi>(async () => numbers.map((number) => ({ number, stayMinutes: 50, reason: '' })))
const make = (must: string[], ask: AskAi | null, more: Partial<CourseRequest> = {}) => makeCourseWith(must, { ...request, ...more }, { ...options, ask })

test('고르지 않은 취향이어도 넣고, 머무는 시간은 AI가 정한다', async () => {
  const ask = answer(1, 2)
  const result = await make(['1'], ask)
  expect(JSON.parse(ask.mock.calls[0][0].input)).toMatchObject({ keep: [1], candidates: [{ name: '카페' }, {}, {}] })
  expect(result).toMatchObject({ ok: true, course: { source: 'ai', stops: [{ placeId: '1', start: 720, end: 770 }, {}] } })
})

test('꼭 갈 곳만으로 찬 코스도 된다', async () => {
  expect(await make(['3', '4'], answer(1, 2))).toMatchObject({ ok: true, course: { stops: [{ placeId: '3' }, { placeId: '4' }] } })
})

test('못 가거나 사라졌거나 동네 밖이면 AI에 묻지 않고 횟수도 쓰지 않는다', async () => {
  const ask = answer(1, 2)
  expect(await make(['2'], ask)).toEqual({ ok: false, message: '월요일에 쉼에 갈 수 없습니다. 그 시각에 영업하지 않습니다. 날짜나 시간을 바꾸거나 빼 주세요.' })
  expect(await make(['1', '6'], ask)).toEqual({ ok: false, message: '꼭 갈 곳 2번의 정보가 없어졌습니다. 빼고 다시 눌러 주세요.' })
  expect(await make(['5'], ask)).toEqual({ ok: false, message: '꼭 갈 곳이 고른 동네 밖에 있습니다. 빼고 다시 눌러 주세요.' })
  expect(ask).not.toHaveBeenCalled()
  expect(await db.usage.count()).toBe(0)
})

test('AI가 빼도 다시 묻지 않고 넣는다', async () => {
  const ask = answer(2, 3)
  const result = await make(['1'], ask)
  expect(ask).toHaveBeenCalledTimes(1)
  expect(result.ok && result.course.stops.map(({ placeId }) => placeId)).toContain('1')
})

test('넣을 자리가 없으면 다시 묻고, 그래도 없으면 예시로 바꾸지 않고 알린다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await db.place.update({ where: { contentId: '1' }, data: { hoursText: '14:00~22:00' } })
  const ask = answer(1) // 그 앞을 채울 곳을 고르지 않아 오래 기다려야 한다
  expect(await make(['1'], ask)).toEqual({ ok: false, message: '꼭 갈 곳을 모두 넣은 코스를 만들지 못했습니다. 시간을 늘리거나 한 곳을 빼 주세요.' })
  expect(ask).toHaveBeenCalledTimes(2)
  expect(JSON.parse(ask.mock.calls[1][0].input).problems).toContainEqual({ number: 1, problem: '고정한 곳이 빠졌습니다' })
})

test('이을 곳이 없으면 취향이나 시간을 바꾸라고 한다', async () => {
  const ask = answer(1)
  expect(await make(['1'], ask, { tastes: ['shopping'] })).toEqual({ ok: false, message: '꼭 갈 곳과 이을 만한 곳이 적습니다. 취향이나 시간을 바꿔 주세요.' })
  expect(ask).not.toHaveBeenCalled()
})

test('AI를 쓸 수 없으면 까닭과 길을 알린다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const message = '지금은 AI로 만들 수 없어 꼭 갈 곳을 넣지 못했습니다. 꼭 갈 곳을 빼면 예시 코스를 볼 수 있습니다.'
  expect(await make(['1'], null)).toEqual({ ok: false, message })
  expect(await make(['1'], async () => { throw new Error('실패') })).toEqual({ ok: false, message })
})

test('API: 꼭 갈 곳이 있으면 409와 이유, 없으면 지금처럼 예시, 넷이면 400', async () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
  const post = (must?: unknown) => POST(new Request('http://localhost/api/courses', { method: 'POST', body: JSON.stringify({ ...request, date: tomorrow, must }) }))
  const refused = await post(['1'])
  expect(refused.status).toBe(409)
  expect((await refused.json()).message).toContain('꼭 갈 곳을 빼면')
  for (const none of [undefined, []]) expect((await (await post(none)).json()).source).toBe('sample')
  for (const bad of [['1', '2', '3', '4'], ['1', '1'], ['x'], '1']) expect((await post(bad)).status).toBe(400)
})

test('API: 동네의 이름 목록을 가까운 곳부터 주고, 캐시를 피하는 주소는 DB를 읽지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const get = (area: string, path = area) => GET(new Request(`http://localhost/api/places/${path}`), { params: Promise.resolve({ area }) })
  const response = await get('seongsu')
  expect(response.headers.get('cache-control')).toContain('s-maxage=3600')
  const places = await response.json()
  expect(places.map(({ id }: { id: string }) => id)).toEqual(['2', '3', '4', '1'])
  expect(places[3]).toEqual({ id: '1', title: '카페', taste: 'cafe', address: '서울 카페' })
  const read = vi.spyOn(db.place, 'findMany').mockRejectedValue(new Error('연결 끊김'))
  for (const path of ['seongsu?a=1', 'seongsu?a=1/api/places/seongsu', '%73eongsu']) expect((await get('seongsu', path)).status).toBe(400)
  expect((await get('nowhere')).status).toBe(400)
  expect(read).not.toHaveBeenCalled()
  const down = await get('seongsu')
  expect(down.status).toBe(503)
  expect(down.headers.get('cache-control')).toBeNull()
})
