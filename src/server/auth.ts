import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { db } from './db'

const DAY = 86_400
const NAMES = ['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const
type AuthEnv = Record<(typeof NAMES)[number], string>

export const authOptions = (env: AuthEnv) =>
  ({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    telemetry: { enabled: false },
    database: prismaAdapter(db, { provider: 'postgresql' }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        includeGrantedScopes: false,
        mapProfileToUser: () => ({ image: undefined }),
      },
    },
    // 서버 컴포넌트는 쿠키를 늘려 줄 수 없어서, 한 달 뒤에 다시 로그인하게 한다. freshAge 0: 언제 로그인했든 탈퇴할 수 있다.
    session: { expiresIn: 30 * DAY, disableSessionRefresh: true, freshAge: 0 },
    account: { updateAccountOnSignIn: false },
    user: { deleteUser: { enabled: true } },
    // 앱이 쓰지 않고, 토큰이나 사진이 저장될 수 있는 길이다.
    disabledPaths: ['/link-social', '/update-user'],
    // 요청 횟수 제한도 함께 꺼진다. 비밀번호 로그인이 없어 맞혀 볼 것이 없다.
    // disableOriginCheck는 테스트에서만 저절로 켜진다. 테스트도 운영과 같게 막는다.
    advanced: { disableOriginCheck: false, ipAddress: { disableIpTracking: true } },
    // 구글 API를 부르지 않으므로 토큰을 갖고 있을 이유가 없다.
    databaseHooks: {
      account: {
        create: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
          }),
        },
      },
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
    },
  }) satisfies BetterAuthOptions

const create = (env: AuthEnv) => betterAuth(authOptions(env))
let auth: ReturnType<typeof create> | undefined

/** 설정이 하나라도 없으면 null이고, 앱은 로그인 없이 돈다. */
export function getAuth() {
  const env = Object.fromEntries(NAMES.map((name) => [name, process.env[name]])) as Partial<AuthEnv>
  if (NAMES.some((name) => !env[name])) return null
  return (auth ??= create(env as AuthEnv))
}

/** 로그인 쿠키가 없으면 DB를 읽지 않는다. */
export async function getUser(headers: Headers): Promise<{ id: string; name: string } | null> {
  const session = await getAuth()?.api.getSession({ headers })
  return session ? { id: session.user.id, name: session.user.name } : null
}
