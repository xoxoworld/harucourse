import { betterAuth } from 'better-auth'
import { testUtils } from 'better-auth/plugins'
import { authOptions } from '../../src/server/auth'
import { authEnv } from './auth-env'

const testAuth = betterAuth({ ...authOptions(authEnv), plugins: [testUtils()] })

/** 구글을 거치지 않고 새 사용자로 로그인한다. */
export async function signIn(name = '테스트 사용자') {
  const { test } = await testAuth.$context
  const user = await test.saveUser(test.createUser({ name, email: `${crypto.randomUUID()}@example.com` }))
  const { headers, cookies } = await test.login({ userId: user.id })
  return { user, headers, cookies }
}
