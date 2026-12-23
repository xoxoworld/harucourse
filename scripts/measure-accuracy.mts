/**
 * AI의 첫 답과 최종 코스를 기록하고 채점한다. 이미 잰 조건은 다시 묻지 않는다.
 * 실행: npx tsx --env-file=.env --env-file=.env.local scripts/measure-accuracy.mts [잴 수. 0이면 채점만] [기록 이름] [동네 id,…]
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { AREAS } from '../src/lib/areas'
import type { CourseRequest, Taste } from '../src/lib/course-request'
import { db } from '../src/server/db'
import { createGemini, type AskAi } from '../src/server/gemini'
import { makeCourse } from '../src/server/make-course'
import { summarize, type Ask, type Entry } from './score'

const FILE = `measurements/${process.argv[3] ?? 'accuracy'}.jsonl`
const MAX_CALLS = 250
const DATES = ['2027-01-04', '2027-01-09', '2027-01-10', '2027-03-01'] // 월, 토, 일, 공휴일
const HOURS = [[10, 14], [12, 19], [11, 21], [17, 22], [14, 18]]
const TASTES: Taste[][] = [['food', 'cafe'], ['shopping', 'food'], ['culture', 'food', 'cafe'], ['shopping', 'food', 'cafe', 'culture']]
const only = process.argv[4]?.split(',')
const REQUESTS = AREAS.filter(({ id }) => only?.includes(id) ?? true).flatMap((area, a) => DATES.flatMap((date, d) => HOURS.map(([start, end], h): Omit<CourseRequest, 'note'> =>
  ({ areaId: area.id, date, start: start * 60, end: end * 60, tastes: TASTES[(a + d + h) % 4] }))))
  .map((request, index): CourseRequest => ({ ...request, note: index % 3 ? '' : '조용하고 덜 걷는 코스' }))

const limit = Number(process.argv[2] ?? REQUESTS.length)
// 조금만 재도 동네와 날짜와 시간이 고루 들어가게 섞는다.
const PER_AREA = DATES.length * HOURS.length
const turn = (index: number) => (index * 3) % PER_AREA
const all = REQUESTS.map((_, index) => index).sort((a, b) => turn(a % PER_AREA) - turn(b % PER_AREA) || a - b)
const SETS: Record<Entry['set'], number[]> = {
  flash: all.slice(0, limit),
  live: all.filter((index) => index % 4 === 0).slice(0, Math.ceil(limit / 4)), // Helium은 하루 20번뿐이다
}

function readEntries(): Entry[] {
  const lines = existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean) : []
  return lines.flatMap((line, i) => {
    try {
      return [JSON.parse(line) as Entry]
    } catch (error) {
      if (i < lines.length - 1) throw error
      return [] // 쓰다가 멈춘 마지막 줄
    }
  })
}

/** 두 묶음이 함께 쓰므로 모델마다 간격을 지킨다. */
function model(name: string, intervalMs: number, timeout?: number) {
  const gemini = createGemini(process.env.GEMINI_API_KEY!, name, timeout)
  let next = 0
  return (asks: Ask[]): AskAi => async (prompt) => {
    const at = Math.max(Date.now(), next)
    next = at + intervalMs
    await new Promise((resolve) => setTimeout(resolve, at - Date.now()))
    const ask: Ask = { model: name, input: prompt.input, seconds: 0 }
    asks.push(ask)
    const started = Date.now()
    try {
      return (ask.picks = await gemini(prompt))
    } catch (error) {
      ask.error = error instanceof Error ? error.message : String(error)
      throw error
    } finally {
      ask.seconds = (Date.now() - started) / 1000
    }
  }
}

const entries = readEntries()
let calls = entries.reduce((sum, { asks }) => sum + asks.length, 0)
let stopped = ''

async function measure(set: Entry['set'], helium: ReturnType<typeof model>, flash: ReturnType<typeof model>) {
  for (const index of SETS[set]) {
    // 동네가 늘면 번호가 바뀌므로 조건으로 찾는다.
    if (entries.some((entry) => entry.set === set && isDeepStrictEqual(entry.request, REQUESTS[index]))) continue
    if (calls >= MAX_CALLS) stopped ||= `요청 ${MAX_CALLS}번을 채워 멈춥니다`
    if (stopped) return
    const asks: Ask[] = []
    const result = await makeCourse(REQUESTS[index], {
      ...(set === 'live' ? { ask: helium(asks), backup: flash(asks) } : { ask: flash(asks) }),
      ip: `${set}-${index}-${Date.now()}`, now: new Date(), salt: 'measure', dailyLimit: 10_000,
    })
    calls += asks.length
    // Helium의 하루 한도는 실제로도 차므로 그대로 잰다.
    if (asks.some(({ model, error }) => model.includes('flash') && /429|quota/i.test(error ?? ''))) {
      stopped = 'Flash-Lite 한도가 차서 멈춥니다. 이 조건은 기록하지 않습니다'
      return
    }
    const entry: Entry = { set, index, request: REQUESTS[index], asks, result }
    entries.push(entry)
    appendFileSync(FILE, `${JSON.stringify(entry)}\n`)
    console.log(`${set} ${index}: ${result.source}, ${asks.map(({ model, seconds, error }) => `${model} ${seconds.toFixed(1)}초${error ? ' 실패' : ''}`).join(', ')}`)
  }
}

if (limit > 0) {
  mkdirSync('measurements', { recursive: true })
  // 반쯤 쓰인 줄 뒤에 이어 쓰지 않게 읽은 것만 남긴다.
  writeFileSync(FILE, entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''))
  const helium = model('gemini-helium', 12_500, 12_000)
  const flash = model('gemini-3.5-flash-lite', 4_500)
  await Promise.all([measure('flash', helium, flash), measure('live', helium, flash)])
  await db.$disconnect()
  if (stopped) console.log(stopped)
}
for (const set of ['flash', 'live'] as const) {
  console.log(set)
  console.dir(summarize(entries.filter((entry) => entry.set === set)), { depth: null })
}
