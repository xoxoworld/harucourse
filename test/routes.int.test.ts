import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { POST } from '../src/app/api/courses/routes/route'
import { db } from '../src/server/db'

const a = { lat: 37.5446, lng: 127.0557 }
const near = { lat: 37.55, lng: 127.0557 }
const far = { lat: 37.498, lng: 127.0276 }
const step = { path: { points: [[127.0557, 37.547], [127.0558, 37.548]] } }
const walk = { route: { properties: { totalTime: 601 }, legs: [{ steps: [step] }] } }
const transit = { status: 'OK', routes: [{ properties: { totalTime: 1800, transfers: 1 }, steps: [{ properties: {} }, step] }] }

const ask = (legs: unknown) => POST(new Request('http://localhost/api/courses/routes', { method: 'POST', body: JSON.stringify({ legs }), headers: { 'x-forwarded-for': '1.2.3.4' } }))
const kakao = vi.fn<typeof fetch>()

beforeEach(async () => {
  vi.stubEnv('USAGE_SALT', 'salt')
  vi.stubEnv('KAKAO_REST_API_KEY', 'test-key')
  vi.stubGlobal('fetch', kakao)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  kakao.mockReset().mockImplementation(async (url) => Response.json(String(url).includes('/walk?') ? walk : transit))
  await db.usage.deleteMany()
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

test('가까우면 걷는 길, 멀면 대중교통을 찾고 필요한 것만 준다', async () => {
  const path = [{ lat: 37.547, lng: 127.0557 }, { lat: 37.548, lng: 127.0558 }]
  expect(await (await ask([[a, near], [near, far]])).json()).toEqual({ routes: [{ minutes: 11, transfers: 0, path }, { minutes: 30, transfers: 1, path }] })
  const [url, init] = kakao.mock.calls[0]
  expect(String(url)).toBe('https://dapi.kakao.com/v2/routing/walk?start_x=127.0557&start_y=37.5446&end_x=127.0557&end_y=37.55')
  expect(init?.headers).toEqual({ Authorization: 'KakaoAK test-key' })
})

test('한 구간이 실패해도 나머지는 주고, 엉뚱한 답은 버린다', async () => {
  // 두 구간을 함께 부르므로 순서가 아니라 주소로 가른다.
  kakao.mockImplementation(async (url) => (String(url).includes(`start_y=${a.lat}`) ? new Response('', { status: 429 }) : Response.json(walk)))
  expect((await (await ask([[a, near], [near, a]])).json()).routes).toEqual([null, expect.objectContaining({ minutes: 11 })])
  kakao.mockResolvedValueOnce(Response.json({ status: 'NO_RESULTS' }))
  expect(await (await ask([[a, near]])).json()).toEqual({ routes: [null] })
  kakao.mockResolvedValueOnce(Response.json({ route: { ...walk.route, legs: [{ steps: [{ path: { points: [[129, 35]] } }] }] } }))
  expect(await (await ask([[a, near]])).json()).toEqual({ routes: [null] })
})

test('하루 한도와 한 사람 한도를 넘으면 카카오를 부르지 않는다', async () => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
  await db.usage.create({ data: { day, key: 'route:walk', count: 900 } })
  expect(await (await ask([[a, near]])).json()).toEqual({ routes: [null] })
  for (let i = 0; i < 14; i++) expect((await ask(Array(7).fill([a, near]))).status).toBe(200) // 99구간
  expect((await ask([[a, near], [near, a]])).status).toBe(429)
  expect(kakao).not.toHaveBeenCalled()
})

test('키가 없으면 어림값을 쓰게 하고, 서울 밖이나 너무 많은 구간은 받지 않는다', async () => {
  vi.stubEnv('KAKAO_REST_API_KEY', '')
  expect(await (await ask([[a, near]])).json()).toEqual({ routes: [null] })
  for (const legs of [[], [[a]], [[a, { lat: 35.1, lng: 129 }]], Array(8).fill([a, near]), 'x']) expect((await ask(legs)).status).toBe(400)
  expect(kakao).not.toHaveBeenCalled()
})
