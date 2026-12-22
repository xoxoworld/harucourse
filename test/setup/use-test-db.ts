import { authEnv } from './auth-env'
import { testDbUrl } from './test-db-url'

process.env.DATABASE_URL = testDbUrl
Object.assign(process.env, authEnv)
