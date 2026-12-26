import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/courses/route'
import { GET as getSample } from '../src/app/api/courses/sample/[area]/[date]/route'
import type { CourseRequest } from '../src/lib/course-request'
import { SAMPLE_PLACE_IDS } from '../src/lib/sample-places'
import { db } from '../src/server/db'
import { BusyError, SlowError, type AskAi } from '../src/server/gemini'
import { makeCourse } from '../src/server/make-course'
import { takeUsage } from '../src/server/usage'

beforeEach(async () => {
  await db.usage.deleteMany()
  await db.place.deleteMany()
  // 짝수 번째는 맛집, 홀수 번째는 카페다.
  await db.place.createMany({
    data: SAMPLE_PLACE_IDS.seongsu.map((contentId, i) => ({
      contentId, typeId: 39, title: `예시${i}`, address: '서울', lat: 37.5446, lng: 127.0557, categoryCode: i % 2 ? 'FD050100' : 'FD010100',
      hoursText: '10:00~22:00', restText: i === 0 ? '매주 월요일' : '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(),
    })),
  })
})
afterEach(() => vi.unstubAllEnvs())
afterAll(() => db.$disconnect())

const now = new Date('2027-01-03T18:00:00Z')
const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 900, tastes: ['food', 'cafe'], note: '' }
// 후보는 취향 순서다. 월요일에는 맛집이 1~3번, 카페가 4~7번이다.
const good: AskAi = async () => [{ number: 1, stayMinutes: 60, reason: '좋아요' }, { number: 4, stayMinutes: 60, reason: '좋아요' }]
const make = (ask: AskAi | null, options: { ip?: string; dailyLimit?: number } = {}) =>
  makeCourse(request, { ask, ip: options.ip ?? '1.2.3.4', now, salt: 'salt', dailyLimit: options.dailyLimit ?? 50 })

test('동시에 불러도 한도만큼만 통과한다', async () => {
  const taken = await Promise.all(Array.from({ length: 10 }, () => takeUsage('ai', 3, now)))
  expect(taken.filter(Boolean)).toHaveLength(3)
})

test('한도는 태평양 시각 자정에 새로 센다', async () => {
  expect(await takeUsage('ai', 1, new Date('2027-01-04T07:59:00Z'))).toBe(true)
  expect(await takeUsage('ai', 1, new Date('2027-01-04T07:59:30Z'))).toBe(false)
  expect(await takeUsage('ai', 1, new Date('2027-01-04T08:00:00Z'))).toBe(true)
  expect(await takeUsage('ai', 0, now)).toBe(false)
})

test('AI가 짠 코스를 돌려준다', async () => {
  const course = await make(good)
  expect(course).toMatchObject({ source: 'ai', notice: null, dropped: [] })
  expect(course.stops).toHaveLength(2)
})

test('AI가 고른 취향을 빠뜨리면 채우고, 넣을 곳이 없으면 무엇이 빠졌는지 말한다', async () => {
  const foods: AskAi = async () => [{ number: 1, stayMinutes: 60, reason: '' }, { number: 2, stayMinutes: 60, reason: '' }]
  const covered = await make(foods)
  expect(covered.stops.map(({ taste }) => taste).toSorted()).toEqual(['cafe', 'food'])
  expect(covered.notice).toBeNull()
  // 카페가 여는 시간을 모르면 넣지 않는다
  await db.place.updateMany({ where: { categoryCode: 'FD050100' }, data: { hoursText: null } })
  const course = await make(foods)
  expect(course.stops.map(({ taste }) => taste)).toEqual(['food', 'food'])
  expect(course.notice).toBe('이번 코스에 넣지 못한 취향이 있습니다: 카페. 시간을 늘리거나 다시 짜 보세요.')
})

test('한 사람은 하루 5번까지, 그 뒤에는 예시 코스', async () => {
  for (let i = 0; i < 5; i += 1) expect((await make(good)).source).toBe('ai')
  expect(await make(good)).toMatchObject({ source: 'sample', notice: '오늘 만들 수 있는 횟수를 모두 썼습니다. 예시 코스를 보여 드립니다.' })
  expect((await make(good, { ip: '5.6.7.8' })).source).toBe('ai')
})

test('전체 한도는 다시 묻기도 세고, 넘으면 예시 코스', async () => {
  let calls = 0
  const wrong: AskAi = async () => { calls += 1; return [...(await good({ system: '', input: '' })), { number: 99, stayMinutes: 60, reason: '' }] }
  expect((await make(wrong, { dailyLimit: 3 })).source).toBe('ai')
  expect(calls).toBe(2)
  // 세 번째 호출은 되고, 다시 묻기는 한도에 막혀 첫 결과를 쓴다.
  expect((await make(wrong, { dailyLimit: 3 })).source).toBe('ai')
  expect(calls).toBe(3)
  expect(await make(wrong, { dailyLimit: 3 })).toMatchObject({ source: 'sample', notice: '오늘 준비된 AI 사용량이 모두 찼습니다. 예시 코스를 보여 드립니다.' })
  expect(calls).toBe(3)
})

test('한도를 넘긴 사람의 요청은 장소 전체를 읽지 않는다', async () => {
  for (let i = 0; i < 5; i += 1) await make(good)
  const find = vi.spyOn(db.place, 'findMany')
  expect((await make(good)).source).toBe('sample')
  expect(find.mock.calls.every(([query]) => query?.where?.contentId)).toBe(true)
  find.mockRestore()
})

test('첫 모델이 바쁘면 다음 모델에 묻고, 둘 다 한도에 센다', async () => {
  const busy = vi.fn<AskAi>(async () => { throw new BusyError('503') })
  const options = { ip: '1.2.3.4', now, salt: 'salt' }
  expect((await makeCourse(request, { ...options, ask: busy, backup: good, dailyLimit: 50 })).source).toBe('ai')
  expect(await db.usage.findFirst({ where: { key: 'ai' } })).toMatchObject({ count: 2 })
  const backup = vi.fn(good)
  expect(await makeCourse(request, { ...options, ask: busy, backup, dailyLimit: 3 })).toMatchObject({ source: 'sample', notice: expect.stringContaining('사용량이 모두') })
  expect(backup).not.toHaveBeenCalled()
})

test('두 모델이 모두 바쁘면 한도가 큰 다음 모델에 한 번만 더 묻는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const busy = async () => { throw new BusyError('503') }
  const options = { ip: '1.2.3.4', now, salt: 'salt', dailyLimit: 50, retryMs: 0 }
  const recovers = vi.fn<AskAi>(good).mockImplementationOnce(busy)
  const first = vi.fn<AskAi>(busy)
  expect((await makeCourse(request, { ...options, ask: first, backup: recovers })).source).toBe('ai')
  expect(first).toHaveBeenCalledTimes(1)
  const always = vi.fn<AskAi>(busy)
  expect((await makeCourse(request, { ...options, ask: busy, backup: always })).source).toBe('sample')
  expect(always).toHaveBeenCalledTimes(2)
})

test('첫 모델이 늦으면 다음 모델에 묻고, 다음 모델도 늦으면 더 기다리게 하지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const slow: AskAi = async () => { throw new SlowError('시간 초과') }
  const options = { ip: '1.2.3.4', now, salt: 'salt', dailyLimit: 50, retryMs: 0 }
  expect((await makeCourse(request, { ...options, ask: slow, backup: good })).source).toBe('ai')
  const backup = vi.fn(slow)
  expect((await makeCourse(request, { ...options, ask: slow, backup })).source).toBe('sample')
  expect(backup).toHaveBeenCalledTimes(1)
})

test('한 번 늦은 첫 모델은 다시 물을 때 건너뛴다', async () => {
  const first = vi.fn<AskAi>(async () => { throw new SlowError('시간 초과') })
  const backup = vi.fn<AskAi>(good).mockImplementationOnce(async () => [{ number: 1, stayMinutes: 60, reason: '' }, { number: 99, stayMinutes: 60, reason: '' }])
  const course = await makeCourse(request, { ask: first, backup, ip: '', now, salt: 'salt', dailyLimit: 50, retryMs: 0 })
  expect(course.source).toBe('ai')
  expect(backup).toHaveBeenCalledTimes(2)
  expect(first).toHaveBeenCalledTimes(1)
})

test('바쁜 것이 아닌 실패는 다음 모델에 묻지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const backup = vi.fn(good)
  const slow: AskAi = async () => { throw new Error('시간 초과') }
  expect((await makeCourse(request, { ask: slow, backup, ip: '', now, salt: 'salt', dailyLimit: 50 })).source).toBe('sample')
  expect(backup).not.toHaveBeenCalled()
})

test('AI가 실패하거나 키가 없으면 예시 코스', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const notice = '지금은 AI로 만들 수 없어 예시 코스를 보여 드립니다.'
  expect(await make(async () => { throw new Error('Gemini 호출 실패') })).toMatchObject({ source: 'sample', notice })
  expect(await make(null)).toMatchObject({ source: 'sample', notice })
  expect(await db.usage.findFirst({ where: { key: 'ai' } })).toMatchObject({ count: 1 })
})

test('예시 코스도 그날 쉬는 곳을 빼고, 고른 취향만 쓴다', async () => {
  const both = await make(null)
  expect(both.stops.length).toBeGreaterThanOrEqual(3)
  expect(both.stops.map((stop) => stop.title)).not.toContain('예시0')
  const cafe = await makeCourse({ ...request, tastes: ['cafe'] }, { ask: null, ip: '', now, salt: 'salt', dailyLimit: 50 })
  expect(new Set(cafe.stops.map((stop) => stop.taste))).toEqual(new Set(['cafe']))
})

test('후보가 모자라면 AI에 묻지 않고 예시 코스', async () => {
  await db.place.updateMany({ data: { gone: true }, where: { title: { notIn: ['예시1'] } } })
  const ask = vi.fn(good)
  expect(await make(ask)).toMatchObject({ source: 'sample', stops: [] })
  expect(ask).not.toHaveBeenCalled()
  expect(await db.usage.count({ where: { key: 'ai' } })).toBe(0)
})

test('예시는 문 여는 시각에 맞춰 늦게 시작한다', async () => {
  await db.place.updateMany({ data: { hoursText: '11:00~21:00' } })
  const course = await makeCourse({ ...request, start: 600, end: 840 }, { ask: null, ip: '', now, salt: '', dailyLimit: 0 })
  expect(course.stops.length).toBeGreaterThanOrEqual(2)
  expect(course.stops[0].start).toBe(660)
})

test('예시도 갈 곳이 없으면 그렇게 말한다', async () => {
  await db.place.updateMany({ data: { hoursText: '08:00~09:00' } })
  expect(await make(null)).toMatchObject({ source: 'sample', stops: [], notice: '그 시간에 여는 곳을 찾지 못했습니다. 시간이나 취향을 바꿔 주세요.' })
})

test('IP 원문을 저장하지 않고, 소금이 다르면 다른 값이 된다', async () => {
  await make(good)
  await makeCourse(request, { ask: good, ip: '1.2.3.4', now, salt: 'other', dailyLimit: 50 })
  expect(await db.usage.count({ where: { NOT: { key: 'ai' } } })).toBe(2)
  expect(JSON.stringify(await db.usage.findMany())).not.toContain('1.2.3.4')
})

const post = (body: string) => POST(new Request('http://localhost/api/courses', { method: 'POST', body }))

test('API: 잘못된 조건은 400이고 한도를 쓰지 않는다', async () => {
  for (const body of ['', '{}', JSON.stringify({ ...request, areaId: 'busan' })]) {
    const response = await post(body)
    expect(response.status).toBe(400)
    expect((await response.json()).message).toBeTruthy()
  }
  expect(await db.usage.count()).toBe(0)
})

test('API: 키가 없으면 예시 코스를 준다', async () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
  const response = await post(JSON.stringify({ ...request, date: tomorrow }))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ source: 'sample' })
})

test('API: 예시 코스는 AI를 부르지도, 횟수를 쓰지도 않는다', async () => {
  vi.stubEnv('GEMINI_API_KEY', 'key')
  vi.stubEnv('USAGE_SALT', 'salt')
  const fetched = vi.spyOn(globalThis, 'fetch')
  const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
  const sample = (area: string, date: string, extra = '') => getSample(new Request(`http://localhost/api/courses/sample/${area}/${date}${extra}`), { params: Promise.resolve({ area, date }) })
  const response = await sample('seongsu', tomorrow)
  expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600, s-maxage=3600')
  expect(await response.json()).toMatchObject({ source: 'sample', notice: 'AI 없이 미리 골라 둔 곳으로 짠 예시 코스를 보여 드립니다.' })
  for (const bad of [sample('seongsu', '2020-01-01'), sample('busan', tomorrow), sample('seongsu', tomorrow, '?1'), sample('seongsu', tomorrow, `?1/api/courses/sample/seongsu/${tomorrow}`)]) expect((await bad).status).toBe(400)
  expect(fetched).not.toHaveBeenCalled()
  fetched.mockRestore()
  expect(await db.usage.count()).toBe(0)
})

test('API: DB가 멈추면 503과 안내를 준다', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const find = vi.spyOn(db.place, 'findMany').mockRejectedValue(new Error('연결 끊김'))
  const tomorrow = new Date(Date.now() + 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10)
  const response = await post(JSON.stringify({ ...request, date: tomorrow }))
  find.mockRestore()
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ message: '지금은 코스를 만들 수 없습니다. 잠시 뒤 다시 눌러 주세요.' })
  expect(error).toHaveBeenCalled()
})

const place = (contentId: string, title: string) => ({
  contentId, typeId: 14, title, address: '서울', lat: 37.5446, lng: 127.0557, categoryCode: 'VE070100',
  hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(),
})

test('긴 하루에는 고르지 않은 명소도 끼우지만 AI에게는 보내지 않는다', async () => {
  await db.place.create({ data: place('900001', '미술관') })
  const ask = vi.fn(good)
  const { stops } = await makeCourse({ ...request, end: 1320 }, { ask, ip: '1.2.3.4', now, salt: 'salt', dailyLimit: 50 })
  expect(stops.filter(({ taste }) => taste === 'culture').map(({ title }) => title)).toEqual(['미술관'])
  expect(ask.mock.calls[0][0].input).not.toContain('미술관')
})
