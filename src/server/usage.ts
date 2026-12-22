import { db } from './db'

/** Gemini 무료 한도가 태평양 시각 자정에 풀리므로 같은 날짜로 센다. */
const pacificDay = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now)

/**
 * 한도가 남았으면 하나 쓰고 true. 한 문장이라 동시에 불러도 한도를 넘지 않는다.
 * shortcut: 지난 날짜의 줄을 지우지 않는다, 하루 이용자가 수천 명이 되면 정리 작업을 더한다
 */
export async function takeUsage(key: string, limit: number, now: Date) {
  if (!(limit >= 1)) return false
  const rows = await db.$queryRaw<unknown[]>`
    INSERT INTO usage (day, key, count) VALUES (${pacificDay(now)}, ${key}, 1)
    ON CONFLICT (day, key) DO UPDATE SET count = usage.count + 1 WHERE usage.count < ${limit}
    RETURNING count`
  return rows.length === 1
}
