import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DELETE } from '../src/app/api/saved/[id]/route'
import { DELETE as UNSHARE, PUT as SHARE } from '../src/app/api/saved/[id]/share/route'
import { POST } from '../src/app/api/saved/route'
import { db } from '../src/server/db'
import { deleteCourse, getCourse, getShared, listCourses, saveCourse, setShared } from '../src/server/saved-courses'
import { signIn } from './setup/auth'

const row = (contentId: string, title: string, extra: object = {}) => ({
  contentId, typeId: 39, title, address: `서울 ${title}`, lat: 37.5446, lng: 127.0557, categoryCode: 'FD010100',
  hoursText: '10:00~22:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(), ...extra,
})
beforeEach(async () => {
  await db.place.deleteMany()
  await db.place.createMany({ data: [row('1', '가', { imageUrl: 'https://tong.visitkorea.or.kr/a.jpg', imageLicense: 'Type1' }), row('2', '나'), row('3', '저녁만', { hoursText: '18:00~22:00' })] })
})
afterEach(() => vi.restoreAllMocks())
afterAll(() => db.$disconnect())

const request = { areaId: 'seongsu' as const, date: '2027-01-04', start: 720, end: 1020, tastes: ['food' as const], note: '비밀 메모' }
const places = [{ placeId: '1', stayMinutes: 60 }, { placeId: '2', stayMinutes: 45 }]
const value = { request, start: 720, places }
const missing = '00000000-0000-4000-8000-000000000000'
async function saved(userId: string, input: Parameters<typeof saveCourse>[1] = value) {
  const result = await saveCourse(userId, input)
  if (!result.ok) throw new Error(result.message)
  return result.id
}

test('이름과 시각은 서버가 DB에서 계산하고, 메모와 브라우저가 보낸 글은 남지 않는다', async () => {
  const { user } = await signIn()
  const fake = { ...value, places: places.map((place) => ({ ...place, title: '광고', reason: 'https://evil.example' })) }
  const id = await saved(user.id, fake)
  const course = await getCourse(user.id, id)
  expect(course).toMatchObject({ id, areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1020, shareId: null })
  expect(course!.stops).toMatchObject([
    { placeId: '1', title: '가', address: '서울 가', start: 720, end: 780, reason: '', travel: null, photo: { url: 'https://tong.visitkorea.or.kr/a.jpg', license: 'Type1' } },
    { placeId: '2', title: '나', end: expect.any(Number), reason: '' },
  ])
  const raw = JSON.stringify(await db.savedCourse.findUnique({ where: { id } }))
  for (const text of ['광고', 'evil', '비밀 메모']) expect(raw).not.toContain(text)
})

test('다시 저장하면 늘지 않고 바뀌며, 공유 주소는 그대로다', async () => {
  const { user } = await signIn()
  const id = await saved(user.id)
  await db.savedCourse.update({ where: { id }, data: { shareId: missing } })
  expect(await saved(user.id, { ...value, id, places: places.toReversed() })).toBe(id)
  const courses = await listCourses(user.id)
  expect(courses).toHaveLength(1)
  expect(courses[0].stops.map(({ title }) => title)).toEqual(['나', '가'])
  expect(courses[0].shareId).toBe(missing)
  await db.savedCourse.delete({ where: { id } })
})

test('남의 코스와 없는 코스는 똑같이 404이고 그대로 남는다', async () => {
  const [{ user: owner }, { user: other }] = [await signIn(), await signIn()]
  const id = await saved(owner.id)
  const before = await getCourse(owner.id, id)
  const theirs = await saveCourse(other.id, { ...value, id, places: [places[1]] })
  expect(theirs).toMatchObject({ ok: false, status: 404 })
  expect(theirs).toEqual(await saveCourse(other.id, { ...value, id: missing }))
  expect(await getCourse(other.id, id)).toBeNull()
  expect(await getCourse(other.id, 'x')).toBeNull()
  expect(await deleteCourse(other.id, id)).toBe(false)
  expect(await listCourses(other.id)).toEqual([])
  expect(await getCourse(owner.id, id)).toEqual(before)
  expect(await deleteCourse(owner.id, id)).toBe(true)
  expect(await getCourse(owner.id, id)).toBeNull()
})

test('사라진 곳이나 갈 수 없는 시각이 있으면 저장하지 않고 이유를 준다', async () => {
  const { user } = await signIn()
  expect(await saveCourse(user.id, { ...value, places: [{ placeId: '3', stayMinutes: 60 }] })).toEqual({ ok: false, status: 409, message: '저녁만에 갈 수 없습니다. 그 시각에 영업하지 않습니다.' })
  await db.place.update({ where: { contentId: '2' }, data: { gone: true } })
  expect(await saveCourse(user.id, value)).toEqual({ ok: false, status: 409, message: expect.stringMatching(/^\d번 장소의 정보가 없어져 저장하지 못했습니다/) })
  expect(await listCourses(user.id)).toEqual([])
})

test('50개까지 저장하고, 가득 차도 이미 저장한 것은 고칠 수 있다', async () => {
  const { user } = await signIn()
  const id = await saved(user.id)
  const { stops, areaId, date, start, end } = (await getCourse(user.id, id))!
  await db.savedCourse.createMany({ data: Array.from({ length: 49 }, () => ({ userId: user.id, areaId, date, start, end, stops })) })
  expect(await saveCourse(user.id, value)).toEqual({ ok: false, status: 409, message: '코스는 50개까지 저장할 수 있습니다. 내 코스에서 지우고 다시 저장해 주세요.' })
  expect(await saved(user.id, { ...value, id })).toBe(id)
})

test('탈퇴하면 저장한 코스도 지워진다', async () => {
  const { user } = await signIn()
  const id = await saved(user.id)
  await db.user.delete({ where: { id: user.id } })
  expect(await db.savedCourse.count({ where: { id } })).toBe(0)
})

test('API: 로그인 401, 잘못된 요청 400, 저장 200, 삭제 204, 없는 코스 404, DB 멈춤 503', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { headers, user } = await signIn()
  // 오늘 12시 코스를 13시에 저장한다.
  vi.useFakeTimers({ now: new Date('2027-01-04T13:00:00+09:00'), toFake: ['Date'] })
  await db.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date('2027-02-01') } })
  try {
    const post = (body: unknown, as = headers) => POST(new Request('http://localhost/api/saved', { method: 'POST', body: JSON.stringify(body), headers: as }))
    const remove = (id: string, as = headers) => DELETE(new Request(`http://localhost/api/saved/${id}`, { method: 'DELETE', headers: as }), { params: Promise.resolve({ id }) })
    expect((await post(value, new Headers())).status).toBe(401)
    expect((await post({ ...value, places: [] })).status).toBe(400)
    const response = await post(value)
    expect(response.status).toBe(200)
    const { id } = await response.json()
    expect((await remove(id, new Headers())).status).toBe(401)
    expect((await remove(id)).status).toBe(204)
    expect((await remove(id)).status).toBe(404)
    expect((await remove('x')).status).toBe(404)
    vi.spyOn(db.savedCourse, 'count').mockRejectedValue(new Error('연결 끊김'))
    expect((await post(value)).status).toBe(503)
  } finally {
    vi.useRealTimers()
  }
})

test('공유는 켜야 보이고, 끄면 그 주소는 다시 살아나지 않는다', async () => {
  const { user } = await signIn('실명')
  const id = await saved(user.id)
  const on = await setShared(user.id, id, true)
  expect(on!.shareId).toMatch(/^[0-9a-f-]{36}$/)
  expect(await setShared(user.id, id, true)).toEqual(on)
  const shared = await getShared(on!.shareId!)
  expect(Object.keys(shared!).toSorted()).toEqual(['areaId', 'date', 'end', 'start', 'stops', 'updatedAt'])
  expect(JSON.stringify(shared)).not.toMatch(new RegExp(`실명|${user.id}|${id}|${user.email}`))

  expect(await setShared(user.id, id, false)).toEqual({ shareId: null })
  expect(await getShared(on!.shareId!)).toBeNull()
  const again = await setShared(user.id, id, true)
  expect(again!.shareId).not.toBe(on!.shareId)
  expect(await getShared(on!.shareId!)).toBeNull()
  expect(await getShared(again!.shareId!)).not.toBeNull()
  // 공유를 켜고 끈 것은 다시 저장한 것이 아니다.
  expect((await getCourse(user.id, id))!.updatedAt).toEqual(shared!.updatedAt)
})

test('동시에 켜도 주소는 하나다', async () => {
  const { user } = await signIn()
  const id = await saved(user.id)
  const results = await Promise.all(Array.from({ length: 5 }, () => setShared(user.id, id, true)))
  expect(new Set(results.map((result) => result!.shareId)).size).toBe(1)
})

test('남의 코스는 켜지도 끄지도 못한다', async () => {
  const [{ user: owner }, { user: other, headers }] = [await signIn(), await signIn()]
  const id = await saved(owner.id)
  expect(await setShared(other.id, id, true)).toBeNull()
  const { shareId } = (await setShared(owner.id, id, true))!
  expect(await setShared(other.id, id, false)).toBeNull()
  expect(await getShared(shareId!)).not.toBeNull()
  expect(await getShared('x')).toBeNull()
  const context = { params: Promise.resolve({ id }) }
  const request = (as: Headers) => new Request(`http://localhost/api/saved/${id}/share`, { method: 'PUT', headers: as })
  expect((await SHARE(request(headers), context)).status).toBe(404)
  expect((await UNSHARE(request(headers), context)).status).toBe(404)
  expect((await SHARE(request(new Headers()), context)).status).toBe(401)
})
