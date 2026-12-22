import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // env()는 값이 없으면 오류를 내서, DB 없이 설치만 하는 환경에서 prisma generate가 실패한다.
  datasource: { url: process.env.DATABASE_URL ?? '' },
})
