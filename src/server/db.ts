import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

const globalForDb = globalThis as unknown as { db?: PrismaClient }

export const db =
  globalForDb.db ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

// 개발 서버가 다시 불러올 때마다 연결이 늘지 않게 한다.
if (process.env.NODE_ENV !== 'production') globalForDb.db = db
