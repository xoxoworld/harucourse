import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { AREAS } from '../src/lib/areas'
import type { CourseRequest } from '../src/lib/course-request'
import { findCandidates } from '../src/server/candidates'
import { db } from '../src/server/db'

beforeEach(async () => {
  await db.place.deleteMany()
})
afterAll(() => db.$disconnect())

const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, tastes: ['food', 'cafe', 'shopping', 'culture'], note: '' }
const save = (contentId: string, extra: object = {}) =>
  db.place.create({
    data: {
      contentId, typeId: 39, title: `가게${contentId}`, address: '서울 성동구', lat: 37.5446, lng: 127.0557, categoryCode: 'FD010100',
      hoursText: '11:00~21:00', restText: '연중무휴', modifiedTime: '1', detailModifiedTime: '1', lastSeenAt: new Date(), ...extra,
    },
  })
const ids = async (change: Partial<CourseRequest> = {}) =>
  (await findCandidates({ ...request, ...change })).map((place) => place.id).sort()

test('사진은 이용 조건을 알 때만 준다', async () => {
  const imageUrl = 'https://tong.visitkorea.or.kr/a.jpg'
  await save('a', { imageUrl, imageLicense: 'Type3' })
  await save('b', { imageUrl })
  await save('c')
  const photos = Object.fromEntries((await findCandidates(request)).map(({ id, photo }) => [id, photo]))
  expect(photos).toEqual({ a: { url: imageUrl, license: 'Type3' }, b: undefined, c: undefined })
})

test('취향을 분류로 나누고 고른 것만 준다', async () => {
  await save('food')
  await save('cafe', { categoryCode: 'FD050100' })
  await save('shop', { typeId: 38, categoryCode: 'SH040300' })
  await save('museum', { typeId: 14, categoryCode: 'VE070100' })
  await save('sight', { typeId: 12, categoryCode: 'HS010100' })
  expect(await ids()).toEqual(['cafe', 'food', 'museum', 'shop', 'sight'])
  expect(await ids({ tastes: ['cafe'] })).toEqual(['cafe'])
  expect(await ids({ tastes: ['culture'] })).toEqual(['museum', 'sight'])
})

test('멀거나 사라졌거나 그 시간에 닫힌 곳은 뺀다', async () => {
  await save('ok')
  await save('unknown', { hoursText: '점포별로 상이함' })
  await save('far', { lat: 37.5446 + 1010 / 111_195 })
  await save('gone', { gone: true })
  await save('closed', { restText: '매주 월요일' })
  await save('night', { hoursText: '19:00~24:00' })
  expect(await ids()).toEqual(['ok', 'unknown'])
})

test('머물 시간이 없거나 마지막 입장이 지난 곳은 뺀다', async () => {
  await save('short', { hoursText: '08:00~12:10' })
  await save('entry', { hoursText: '10:00~18:00 (입장 마감 11:30)' })
  await save('late', { hoursText: '18:50~23:00' })
  await save('ok', { hoursText: '08:00~12:15' })
  expect(await ids()).toEqual(['ok'])
})

test('부를 때마다 섞는다', async () => {
  for (const id of ['a', 'b', 'c']) await save(id)
  const values = (list: number[]) => () => list.shift()!
  const order = async (list: number[]) => (await findCandidates(request, { random: values(list) })).map(({ id }) => id)
  expect(await order([0.1, 0.2, 0.3])).toEqual(['a', 'b', 'c'])
  expect(await order([0.3, 0.2, 0.1])).toEqual(['c', 'b', 'a'])
})

test('바뀐 뒤 상세를 다시 받지 못한 곳은 영업시간을 모르는 것으로 준다', async () => {
  await save('stale', { modifiedTime: '2', restText: '매주 월요일' })
  expect(await findCandidates(request)).toMatchObject([{ id: 'stale', hoursText: null, restText: null, taste: 'food' }])
})

test('취향마다 20곳까지, 영업시간을 아는 곳부터 준다', async () => {
  for (let i = 0; i < 15; i += 1) {
    await save(`known${i}`)
    await save(`unknown${i}`, { hoursText: '' })
  }
  const random = () => 0.3
  const found = await findCandidates(request, { random })
  expect(found).toHaveLength(20)
  expect(found.filter((place) => place.id.startsWith('known'))).toHaveLength(15)
  expect(await findCandidates(request, { random })).toEqual(found)
})

test('반경이 넓은 동네는 먼 곳도 넣고, 그 둘레만 읽는다', async () => {
  const sangbong = AREAS.find(({ id }) => id === 'sangbong')!
  const { lat, lng } = sangbong
  const east = (meters: number) => ({ lat, lng: lng + meters / (111_195 * Math.cos((lat * Math.PI) / 180)) })
  await save('north', { lat: lat + 2900 / 111_195, lng })
  await save('east', east(2900))
  await save('out', east(3100))
  await save('seongsu')
  const find = vi.spyOn(db.place, 'findMany')
  expect(await ids({ areaId: 'sangbong' })).toEqual(['east', 'north'])
  const read = await find.mock.results[0].value as { contentId: string }[]
  expect(read.map(({ contentId }) => contentId)).not.toContain('seongsu')
  find.mockRestore()
})

test('반경이 넓은 동네는 자기 장소부터 쓰고, 다섯 곳이 안 될 때만 이웃 동네의 장소로 메운다', async () => {
  const near = (id: string) => { const { lat, lng } = AREAS.find((area) => area.id === id)!; return { lat, lng } }
  const cafe = { categoryCode: 'FD050100' }
  for (let i = 0; i < 6; i += 1) {
    await save(`own${i}`, near('konkuk'))
    await save(`food${i}`)
    await save(`cafe${i}`, cafe)
  }
  await save('owncafe', { ...cafe, ...near('konkuk') })
  expect(await ids({ areaId: 'konkuk', tastes: ['food'] })).toEqual(['own0', 'own1', 'own2', 'own3', 'own4', 'own5'])
  const cafes = await ids({ areaId: 'konkuk', tastes: ['cafe'] })
  expect(cafes).toHaveLength(5)
  expect(cafes).toContain('owncafe')
})

test('반경이 1km인 동네는 이웃과 겹치는 곳도 똑같이 쓴다', async () => {
  const [jongno, anguk] = ['jongno', 'anguk'].map((id) => AREAS.find((area) => area.id === id)!)
  for (let i = 0; i < 6; i += 1) await save(`own${i}`, { lat: jongno.lat, lng: jongno.lng })
  await save('anguk', { lat: anguk.lat, lng: anguk.lng })
  expect(await ids({ areaId: 'jongno' })).toContain('anguk')
})
