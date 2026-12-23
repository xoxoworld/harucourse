import { PrismaPg } from '@prisma/adapter-pg'
import { Pool, type PoolClient } from 'pg'
import { PrismaClient } from '../generated/prisma/client'

type Done = (error: Error | undefined, client: PoolClient | undefined, release: (error?: Error | boolean) => void) => void

/** 연결을 여는 중에 끊기면 한 번 더 연다. 아직 쿼리를 보내기 전이라 같은 저장이 두 번 되지 않는다. */
class RetryPool extends Pool {
  override connect(): Promise<PoolClient>
  override connect(done: Done): void
  override connect(done?: Done): Promise<PoolClient> | void {
    const client = super.connect().catch((error) => {
      console.warn('DB에 다시 연결합니다:', error)
      return super.connect()
    })
    if (!done) return client
    client.then((opened) => done(undefined, opened, opened.release), (error) => done(error, undefined, () => {}))
  }
}

export const createDb = (connectionString = process.env.DATABASE_URL) =>
  new PrismaClient({ adapter: new PrismaPg(new RetryPool({ connectionString }), { disposeExternalPool: true }) })

const globalForDb = globalThis as unknown as { db?: PrismaClient }

export const db = globalForDb.db ?? createDb()

// 개발 서버가 다시 불러올 때마다 연결이 늘지 않게 한다.
if (process.env.NODE_ENV !== 'production') globalForDb.db = db
