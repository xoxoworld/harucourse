import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST as ALTERNATIVES } from '../src/app/api/courses/alternatives/route'
import { POST as SAVE } from '../src/app/api/saved/route'
import { AREAS } from '../src/lib/areas'
import type { CourseRequest } from '../src/lib/course-request'
import { parsePopup } from '../src/lib/parse-popup'
import type { Prisma } from '../src/generated/prisma/client'
import { findCandidates, findPlaces } from '../src/server/candidates'
import { db } from '../src/server/db'
import type { AskAi } from '../src/server/gemini'
import { makeCourse, remakeCourse } from '../src/server/make-course'
import { getCourse } from '../src/server/saved-courses'
import { signIn } from './setup/auth'

const here = { lat: 37.5446, lng: 127.0557 }
const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, tastes: ['food', 'popup'], note: '' }
const popup = (userId: string, extra: Partial<Prisma.PopupUncheckedCreateInput> = {}) =>
  db.popup.create({ data: { userId, title: '내 팝업', ...here, firstDay: '2027-01-01', lastDay: '2027-01-10', opens: 660, closes: 1200, url: 'https://secret.example/', ...extra } })
const titles = async (userId: string | null | undefined, change: Partial<CourseRequest> = {}) =>
  (await findCandidates({ ...request, ...change }, { userId })).map(({ title }) => title).sort()

beforeEach(async () => {
  await db.usage.deleteMany()
  await db.place.deleteMany()
  await db.place.create({ data: {
    contentId: '1', typeId: 39, title: '식당', address: '서울', ...here, categoryCode: 'FD010100',
    hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(),
  } })
})
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })
afterAll(() => db.$disconnect())

test('방문일이 기간 안인 내 팝업만 후보가 된다', async () => {
  const [{ user: me }, { user: other }] = [await signIn(), await signIn()]
  await popup(me.id, { title: '첫날', firstDay: '2027-01-04' })
  await popup(me.id, { title: '마지막 날', lastDay: '2027-01-04' })
  await popup(me.id, { title: '끝남', lastDay: '2027-01-03' })
  await popup(me.id, { title: '아직', firstDay: '2027-01-05' })
  await popup(me.id, { title: '홍대', lat: 37.5568, lng: 126.9237 })
  await popup(me.id, { title: '밤에만', opens: 1200, closes: 1440 })
  await popup(other.id, { title: '남의 것' })
  expect(await titles(me.id)).toEqual(['마지막 날', '식당', '첫날'])
  expect(await titles(me.id, { tastes: ['food'] })).toEqual(['식당'])
  expect(await titles(null)).toEqual(['식당'])
  expect(await titles(undefined)).toEqual(['식당'])
})

test('넓은 동네의 가장자리와 이웃 역에 가까운 팝업도 그 동네의 코스에 들어간다', async () => {
  const { user } = await signIn()
  const at = (id: string, meters = 0) => { const { lat, lng } = AREAS.find((area) => area.id === id)!; return { lat: lat + meters / 111_195, lng } }
  const edge = { title: '상봉 끝', ...at('sangbong', 2900) }
  expect(parsePopup({ ...edge, firstDay: '2027-01-01', lastDay: '2027-01-10', opens: null, closes: null, url: null }, new Date('2027-01-03T18:00:00Z')).ok).toBe(true)
  await popup(user.id, edge)
  expect(await titles(user.id, { areaId: 'sangbong', tastes: ['popup'] })).toEqual(['상봉 끝'])
  for (let i = 0; i < 5; i += 1) await popup(user.id, { title: `건대${i}`, ...at('konkuk') })
  await popup(user.id, { title: '성수역' })
  expect(await titles(user.id, { areaId: 'konkuk', tastes: ['popup'] })).toContain('성수역')
})

test('후보에는 끝나는 날이 있고 링크는 없다', async () => {
  const { user } = await signIn()
  const { id } = await popup(user.id)
  const bare = await popup(user.id, { title: '시각 모름', opens: null, closes: null })
  const mine = { userId: user.id, date: request.date }
  const shape = { id, title: '내 팝업', address: '지도에서 고른 위치', ...here, taste: 'popup', hoursText: '11:00~20:00', restText: null, until: '2027-01-10' }
  expect(await findPlaces(['1', id], mine)).toEqual([expect.objectContaining({ id: '1' }), shape])
  expect(await findPlaces([id, '1'], mine)).toMatchObject([{ id }, { id: '1' }])
  expect(await findPlaces([bare.id], mine)).toMatchObject([{ hoursText: null }])
  expect(await findPlaces([id])).toEqual([])
  expect(await findPlaces([id], { ...mine, date: '2027-01-11' })).toEqual([])
  expect(JSON.stringify(await findCandidates(request, { userId: user.id }))).not.toContain('secret.example')
})

const all: AskAi = async ({ input }) =>
  (JSON.parse(input).candidates as { number: number }[]).map(({ number }) => ({ number, stayMinutes: 60, reason: '' }))
const options = { ip: '1.2.3.4', now: new Date('2027-01-03T18:00:00Z'), salt: 'salt', dailyLimit: 50, retryMs: 0, ask: all }

test('AI 코스에 들어가고, 고정하고 다시 짤 수 있다', async () => {
  const { user } = await signIn()
  const { id } = await popup(user.id)
  const made = await makeCourse(request, { ...options, userId: user.id })
  expect(made.source).toBe('ai')
  expect(made.stops.find(({ placeId }) => placeId === id)).toMatchObject({ taste: 'popup', until: '2027-01-10', hours: 'open', restKnown: false })

  await popup(user.id, { title: '새 팝업' })
  const again = { request, keep: [{ placeId: id, stayMinutes: 45 }], avoid: ['1'] }
  const remade = await remakeCourse(again, { ...options, userId: user.id })
  expect(remade.ok && remade.course.stops.map(({ title }) => title).sort()).toEqual(['내 팝업', '새 팝업'])
  expect(await remakeCourse(again, options)).toEqual({ ok: false, message: '고정한 곳의 정보가 없어져 지금 코스를 그대로 둡니다.' })
})

const post = (headers: Headers | undefined, body: object) => new Request('http://localhost:3100/api', { method: 'POST', headers, body: JSON.stringify(body) })
const at = () => vi.useFakeTimers({ now: new Date('2027-01-03T18:00:00Z'), toFake: ['Date'] })

test('바꾸기는 내 다른 팝업을 권하고, 로그인이 풀리면 다른 취향을 권한다', async () => {
  vi.stubEnv('USAGE_SALT', 'salt')
  const { user, headers } = await signIn()
  const { id } = await popup(user.id)
  await popup(user.id, { title: '다른 팝업' })
  at()
  const body = { request, start: 720, index: 0, places: [{ placeId: id, stayMinutes: 60 }] }
  expect(await (await ALTERNATIVES(post(headers, body))).json()).toMatchObject({ places: [{ title: '다른 팝업', until: '2027-01-10' }] })
  // 로그인이 풀리면 팝업은 없는 곳이다. 그 자리에 갈 만한 다른 취향을 권한다.
  expect((await (await ALTERNATIVES(post(undefined, body))).json()).places.map(({ title }: { title: string }) => title)).toEqual(['식당'])
})

test('저장할 때 기간과 주인을 다시 본다', async () => {
  const [{ user, headers }, { user: other }] = [await signIn(), await signIn()]
  const { id } = await popup(user.id)
  const theirs = await popup(other.id)
  at()
  const save = (placeId: string) => SAVE(post(headers, { request, start: 720, places: [{ placeId, stayMinutes: 60 }] }))
  const response = await save(id)
  expect(response.status).toBe(200)
  const course = await getCourse(user.id, (await response.json()).id)
  expect(course!.stops).toMatchObject([{ title: '내 팝업', until: '2027-01-10' }])
  expect(JSON.stringify(course)).not.toContain('secret.example')

  await db.popup.update({ where: { id }, data: { lastDay: '2027-01-03' } })
  for (const gone of [id, theirs.id]) {
    const refused = await save(gone)
    expect([refused.status, await refused.json()]).toEqual([409, { message: '1번 장소의 정보가 없어져 저장하지 못했습니다. 그 자리를 바꿔 주세요.' }])
  }
})

test('팝업 두 곳이 없어져도 한 자리씩 바꿔 저장할 수 있다', async () => {
  vi.stubEnv('USAGE_SALT', 'salt')
  const { user, headers } = await signIn()
  const gone = [await popup(user.id), await popup(user.id)].map(({ id }) => id)
  await db.place.create({ data: { ...(await db.place.findFirstOrThrow()), contentId: '2', title: '둘째 식당' } })
  await db.popup.deleteMany({ where: { userId: user.id } })
  at()
  let ids = ['1', ...gone]
  const places = () => ids.map((placeId) => ({ placeId, stayMinutes: 60 }))
  const refused = await SAVE(post(headers, { request, start: 720, places: places() }))
  expect([refused.status, await refused.json()]).toEqual([409, { message: '2번, 3번 장소의 정보가 없어져 저장하지 못했습니다. 그 자리를 바꿔 주세요.' }])
  const others = async (index: number) => (await (await ALTERNATIVES(post(headers, { request, start: 720, index, places: places() }))).json()).places.map(({ placeId }: { placeId: string }) => placeId)
  expect(await others(0)).toEqual(['2'])
  expect(await others(1)).toEqual(['2'])
  ids = ['1', '2']
  expect((await SAVE(post(headers, { request, start: 720, places: places() }))).status).toBe(200)
})

test('팝업을 골랐는데 못 넣었으면 까닭을 말한다', async () => {
  const { user } = await signIn()
  await db.place.create({ data: { ...(await db.place.findFirstOrThrow()), contentId: '2', title: '둘째 식당' } })
  const make = (change: Partial<CourseRequest> = {}, ask = all) => makeCourse({ ...request, ...change }, { ...options, ask, userId: user.id })
  expect((await make()).notice).toBe('그날 이 동네에서 갈 수 있는 내 팝업이 없어 다른 곳으로 짰습니다.')
  await popup(user.id)
  expect((await make()).notice).toBeNull()
  const skip: AskAi = async ({ input }) =>
    (JSON.parse(input).candidates as { number: number; taste: string }[]).filter(({ taste }) => taste !== '팝업').map(({ number }) => ({ number, stayMinutes: 180, reason: '' }))
  expect((await make({}, skip)).notice).toBeNull()
  // 여는 동안이 30분뿐이라 코드도 넣지 못한다
  await db.popup.updateMany({ data: { opens: 1110 } })
  expect((await make({}, skip)).notice).toBe('이번에는 내 팝업을 넣지 못했습니다. 조건을 바꾸거나 다시 짜 보세요.')
  expect((await make({ tastes: ['food'] })).notice).toBeNull()
})

test('팝업만 골라 코스가 안 되면 다른 취향도 고르라고 한다', async () => {
  const { user } = await signIn()
  await popup(user.id)
  const only = { ...request, tastes: ['popup' as const] }
  expect(await makeCourse(only, { ...options, userId: user.id })).toMatchObject({ stops: [], notice: '조건에 맞는 곳이 적어 코스를 만들지 못했습니다. 다른 취향도 함께 골라 주세요.' })
  expect((await makeCourse(only, { ...options, ask: null, userId: user.id })).notice).toBe('지금은 AI로 만들 수 없어 코스를 만들지 못했습니다. 다른 취향도 함께 골라 주세요.')
})
