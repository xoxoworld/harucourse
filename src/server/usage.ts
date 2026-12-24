import { createHmac } from 'node:crypto'
import { db } from './db'

/** Vercel이 이 헤더를 직접 채우므로 이용자가 바꿀 수 없다. */
export const clientIp = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''

/** IP 원문 대신 저장하는 값 */
export const personKey = (ip: string, salt: string) => createHmac('sha256', salt).update(ip).digest('hex')

/** Gemini 무료 한도가 태평양 시각 자정에 풀리므로 같은 날짜로 센다. */
const PACIFIC = 'America/Los_Angeles'
const dayIn = (timeZone: string, now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)

/**
 * 한도가 남았으면 count만큼 쓰고 true. 한 문장이라 동시에 불러도 한도를 넘지 않는다.
 * shortcut: 지난 날짜의 줄을 지우지 않는다, 하루 이용자가 수천 명이 되면 정리 작업을 더한다
 */
export async function takeUsage(key: string, limit: number, now: Date, { count = 1, timeZone = PACIFIC } = {}) {
  if (!(limit >= count)) return false
  const rows = await db.$queryRaw<unknown[]>`
    INSERT INTO usage (day, key, count) VALUES (${dayIn(timeZone, now)}, ${key}, ${count})
    ON CONFLICT (day, key) DO UPDATE SET count = usage.count + ${count} WHERE usage.count + ${count} <= ${limit}
    RETURNING count`
  return rows.length === 1
}
