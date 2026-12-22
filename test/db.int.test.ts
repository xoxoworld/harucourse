import { afterAll, beforeEach, expect, test } from 'vitest'
import { db } from '../src/server/db'

beforeEach(async () => {
  await db.place.deleteMany()
})
afterAll(() => db.$disconnect())

test('같은 contentId로 두 번 저장하면 한 줄이다', async () => {
  const place = {
    contentId: '1', typeId: 39, title: '가게', address: '서울', lat: 37.5, lng: 127,
    categoryCode: 'FD010100', modifiedTime: '20261214104245', lastSeenAt: new Date(),
  }
  await db.place.upsert({ where: { contentId: '1' }, create: place, update: place })
  await db.place.upsert({ where: { contentId: '1' }, create: place, update: { ...place, title: '새 이름' } })
  expect(await db.place.findMany()).toMatchObject([{ title: '새 이름', hoursText: null, gone: false }])
})
