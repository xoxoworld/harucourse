import { connect, createServer, type AddressInfo } from 'node:net'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { createDb, db } from '../src/server/db'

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

/** 앞의 몇 번은 연결을 받자마자 끊고, 그 뒤로는 진짜 DB에 이어 준다. */
async function flakyDb(drops: number) {
  const real = new URL(process.env.DATABASE_URL!)
  let tries = 0
  const server = createServer((socket) => {
    tries += 1
    socket.on('error', () => {})
    if (tries <= drops) return void socket.resetAndDestroy()
    const upstream = connect(Number(real.port), real.hostname)
    upstream.on('error', () => socket.destroy())
    socket.pipe(upstream).pipe(socket)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const url = new URL(real)
  url.hostname = '127.0.0.1'
  url.port = String((server.address() as AddressInfo).port)
  const flaky = createDb(url.href)
  return { flaky, tries: () => tries, close: async () => { await flaky.$disconnect(); server.close() } }
}

test('연결을 여는 중에 끊기면 한 번 더 연결한다', async () => {
  const { flaky, tries, close } = await flakyDb(1)
  expect(await flaky.place.count()).toBe(0)
  expect(await flaky.$transaction(async (tx) => tx.place.count())).toBe(0)
  expect(tries()).toBe(2)
  await close()
})

test('계속 끊기면 두 번만 해 보고 실패를 알린다', async () => {
  const { flaky, tries, close } = await flakyDb(Infinity)
  await expect(flaky.place.count()).rejects.toThrow()
  expect(tries()).toBe(2)
  await close()
})
