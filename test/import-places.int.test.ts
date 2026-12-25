import { afterAll, beforeEach, expect, test } from 'vitest'
import { AREAS } from '../src/lib/areas'
import { db } from '../src/server/db'
import { importPlaces } from '../src/server/import-places'
import type { ListedPlace, TourApi } from '../src/server/tour-api'

beforeEach(async () => {
  await db.place.deleteMany()
})
afterAll(() => db.$disconnect())

const listed = (id: number, extra: Partial<ListedPlace> = {}): ListedPlace => ({
  contentId: String(id), typeId: 39, title: `가게${id}`, address: '서울', lat: 37.5, lng: 127, categoryCode: 'FD010100',
  modifiedTime: '20260101000000', imageUrl: null, imageLicense: null, ...extra,
})

function fakeApi(places: ListedPlace[]) {
  const detailed: string[] = []
  const api: TourApi = {
    // 같은 장소가 여러 동네에서 나온다.
    list: async (_area, typeId) => places.filter((place) => place.typeId === typeId),
    detail: async (contentId) => {
      detailed.push(contentId)
      return { hoursText: '11:00~21:00', restText: '' }
    },
  }
  return { api, detailed }
}
const all = { maxDetails: 100 }

test('두 번 가져와도 줄이 늘지 않고, 바뀐 곳만 상세를 다시 받는다', async () => {
  const first = fakeApi([listed(1), listed(2)])
  expect(await importPlaces(first.api, all)).toEqual({ listed: 2, details: 2, remaining: 0 })
  const second = fakeApi([listed(1), listed(2, { modifiedTime: '20260202000000', title: '새 이름' })])
  expect(await importPlaces(second.api, all)).toEqual({ listed: 2, details: 1, remaining: 0 })
  expect(second.detailed).toEqual(['2'])
  expect(await db.place.findMany({ orderBy: { contentId: 'asc' } })).toMatchObject([
    { title: '가게1', hoursText: '11:00~21:00', restText: '' },
    { title: '새 이름' },
  ])
})

test('걸러진 곳과 중복, 서울 밖은 저장하지 않는다', async () => {
  const shop = { typeId: 38 }
  const { api } = fakeApi([listed(2, { address: '경기도 광명시 철산로 1' }), listed(1, { ...shop, title: '홍익약국' }), listed(9, { ...shop, title: '쌈지길' }), listed(10, { ...shop, title: '쌈지길[면세점]' })])
  await importPlaces(api, all)
  expect(await db.place.findMany()).toMatchObject([{ contentId: '9' }])
})

test('한 번에 받을 수를 넘으면 다음 실행이 이어받는다', async () => {
  const { api, detailed } = fakeApi([1, 2, 3, 4, 5].map((id) => listed(id)))
  expect(await importPlaces(api, { maxDetails: 3 })).toEqual({ listed: 5, details: 3, remaining: 2 })
  expect(await importPlaces(api, { maxDetails: 3 })).toEqual({ listed: 5, details: 2, remaining: 0 })
  expect(new Set(detailed).size).toBe(5)
})

test('상세가 도중에 실패해도 그 전에 받은 것은 남는다', async () => {
  const { api } = fakeApi(Array.from({ length: 20 }, (_, i) => listed(i + 1)))
  let calls = 0
  const limited: TourApi = { ...api, detail: async () => {
    calls += 1
    if (calls > 8) throw new Error('한도 초과')
    return { hoursText: '11:00~21:00', restText: '' }
  } }
  await expect(importPlaces(limited, all)).rejects.toThrow('한도 초과')
  expect(await db.place.count({ where: { hoursText: { not: null } } })).toBe(8)
  expect(calls).toBeLessThanOrEqual(12)
})

test('목록에서 사라진 곳은 후보에서 빼고, 다시 나타나면 되돌린다', async () => {
  const gone = async () => (await db.place.findUniqueOrThrow({ where: { contentId: '2' } })).gone
  await importPlaces(fakeApi([listed(1), listed(2)]).api, all)
  await importPlaces(fakeApi([listed(1)]).api, all)
  expect(await gone()).toBe(true)
  await importPlaces(fakeApi([listed(1), listed(2)]).api, all)
  expect(await gone()).toBe(false)
})

test('목록을 끝까지 받지 못했으면 아무것도 빼지 않는다', async () => {
  await importPlaces(fakeApi([listed(1), listed(2)]).api, all)
  const { api } = fakeApi([listed(1)])
  const broken: TourApi = { ...api, list: async (area, typeId) => {
    if (typeId === 12) throw new Error('목록 실패')
    return api.list(area, typeId)
  } }
  await expect(importPlaces(broken, all)).rejects.toThrow('목록 실패')
  await expect(importPlaces(fakeApi([]).api, all)).rejects.toThrow(/한 곳도/)
  expect(await db.place.count({ where: { gone: true } })).toBe(0)
})

test('처음 보는 쇼핑은 동네마다 가까운 40곳만 상세를 받고, 받아 둔 곳은 바뀌면 다시 받는다', async () => {
  const seongsu = AREAS.find(({ id }) => id === 'seongsu')!
  const shops = Array.from({ length: 42 }, (_, i) => listed(i + 1, { typeId: 38, lat: seongsu.lat + (i * 10) / 111_195, lng: seongsu.lng }))
  const food = listed(99, { lat: seongsu.lat + 900 / 111_195, lng: seongsu.lng })
  const first = fakeApi([...shops, food])
  expect(await importPlaces(first.api, all)).toEqual({ listed: 43, details: 41, remaining: 0 })
  expect(first.detailed).toContain('99')
  expect(first.detailed).not.toContain('41')
  // 먼저 받아 둔 1번이 멀어지고 내용도 바뀌었다.
  const moved = fakeApi([{ ...shops[0], lat: seongsu.lat + 950 / 111_195, modifiedTime: '20260202000000' }, ...shops.slice(1), food])
  await importPlaces(moved.api, all)
  expect(moved.detailed.toSorted()).toEqual(['1', '41'])
})

test('한도에 걸릴 때 쇼핑이 뒤로 밀린다', async () => {
  const { api, detailed } = fakeApi([listed(1, { typeId: 38, lat: 37.5446, lng: 127.0557 }), listed(2), listed(3)])
  await importPlaces(api, { maxDetails: 2 })
  expect(detailed.toSorted()).toEqual(['2', '3'])
})
