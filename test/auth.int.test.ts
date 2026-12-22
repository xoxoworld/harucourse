import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { GET, POST } from '../src/app/api/auth/[...all]/route'
import { getAuth, getUser } from '../src/server/auth'
import { db } from '../src/server/db'
import { authEnv } from './setup/auth-env'
import { signIn } from './setup/auth'

const base = authEnv.BETTER_AUTH_URL
const email = 'login-test@example.com'
const profile = { iss: 'https://accounts.google.com', aud: 'test-client', sub: 'google-1', email, email_verified: true, name: '홍길동', picture: 'https://example.com/me.png' }
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

beforeEach(async () => { await db.user.deleteMany({ where: { email } }) })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
afterAll(() => db.$disconnect())

const cookiesOf = (response: Response) => response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
const post = (path: string, body: object, cookie = '') => POST(new Request(`${base}/api/auth${path}`, {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: base, 'user-agent': 'test-browser', 'x-forwarded-for': '203.0.113.7', cookie },
}))

async function login(changeState = (state: string) => state) {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('https://oauth2.googleapis.com/token')) throw new Error(`막은 주소: ${url}`)
    return Response.json({ access_token: 'secret-access', refresh_token: 'secret-refresh', id_token: `${part({ alg: 'RS256', kid: '1' })}.${part(profile)}.sig`, expires_in: 3600, token_type: 'Bearer', scope: 'openid' })
  })
  const started = await post('/sign-in/social', { provider: 'google', callbackURL: '/', errorCallbackURL: '/?login=failed' })
  const url = new URL((await started.json()).url)
  const callback = await GET(new Request(`${base}/api/auth/callback/google?code=code&state=${changeState(url.searchParams.get('state')!)}`, {
    headers: { cookie: cookiesOf(started), 'user-agent': 'test-browser', 'x-forwarded-for': '203.0.113.7' },
  }))
  return { url, callback, cookie: cookiesOf(callback) }
}

test('구글에는 이름과 이메일만 요청한다', async () => {
  const { url } = await login()
  expect(url.origin).toBe('https://accounts.google.com')
  expect(url.searchParams.get('scope')!.split(' ').toSorted()).toEqual(['email', 'openid', 'profile'])
  expect(url.searchParams.get('include_granted_scopes')).toBeNull()
  expect(url.searchParams.get('redirect_uri')).toBe(`${base}/api/auth/callback/google`)
})

test('로그인하면 사용자가 하나 생기고, 토큰 · 사진 · IP · 브라우저 정보는 두 번째 로그인 뒤에도 없다', async () => {
  await login()
  const { cookie } = await login()
  expect(await getUser(new Headers({ cookie }))).toEqual({ id: expect.any(String), name: '홍길동' })
  const users = await db.user.findMany({ where: { email }, include: { accounts: true, sessions: true } })
  expect(users).toHaveLength(1)
  expect(users[0].image).toBeNull()
  expect(users[0].accounts).toHaveLength(1)
  expect(users[0].accounts[0]).toMatchObject({ accessToken: null, refreshToken: null, idToken: null })
  expect(users[0].sessions).toHaveLength(2)
  for (const session of users[0].sessions) expect(session).toMatchObject({ ipAddress: null, userAgent: null })
})

test('state가 다르면 로그인되지 않는다', async () => {
  const { cookie } = await login((state) => `${state}x`)
  expect(await getUser(new Headers({ cookie }))).toBeNull()
  expect(await db.user.count({ where: { email } })).toBe(0)
})

test('하루가 지난 로그인으로도 탈퇴되고, 그 사람의 줄이 모두 없어진다', async () => {
  const { cookie } = await login()
  const { id: userId } = await db.user.findUniqueOrThrow({ where: { email } })
  await db.session.updateMany({ where: { userId }, data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } })
  expect((await post('/delete-user', {}, cookie)).status).toBe(200)
  expect(await db.user.count({ where: { id: userId } })).toBe(0)
  expect(await db.session.count({ where: { userId } })).toBe(0)
  expect(await db.account.count({ where: { userId } })).toBe(0)
  expect(await getUser(new Headers({ cookie }))).toBeNull()
})

test('다른 사이트로는 돌려보내지 않는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await post('/sign-in/social', { provider: 'google', callbackURL: 'https://evil.example/' })
  expect(response.status).toBe(403)
})

test.each(Object.keys(authEnv))('%s가 없으면 로그인이 꺼진다', async (name) => {
  const { headers } = await signIn()
  expect(await getUser(headers)).not.toBeNull()
  vi.stubEnv(name, '')
  expect(getAuth()).toBeNull()
  expect(await getUser(headers)).toBeNull()
  expect((await post('/sign-in/social', { provider: 'google' })).status).toBe(404)
})

test('쓰지 않는 길로 구글 토큰이나 사진을 넣을 수 없다', async () => {
  const { cookie } = await login()
  expect((await post('/link-social', { provider: 'google', callbackURL: '/', scopes: ['https://www.googleapis.com/auth/calendar'] }, cookie)).status).toBe(404)
  expect((await post('/update-user', { image: 'https://example.com/me.png' }, cookie)).status).toBe(404)
  expect((await db.user.findUniqueOrThrow({ where: { email } })).image).toBeNull()
})
