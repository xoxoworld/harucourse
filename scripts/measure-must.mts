/**
 * 꼭 갈 곳 1~3곳을 넣은 코스를 실제 AI로 20번 짜고 채점한다. 이미 잰 조건은 다시 묻지 않는다. 첫 번호를 20, 40으로 바꾸면 겹치지 않는 새 조건이다.
 * 실행: npx tsx --env-file=.env --env-file=.env.local scripts/measure-must.mts [기록 이름] [첫 번호]
 */
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { AREAS } from '../src/lib/areas'
import type { CourseRequest, Taste } from '../src/lib/course-request'
import { mustProblem } from '../src/lib/must'
import { findPlaces, listPlaces } from '../src/server/candidates'
import { db } from '../src/server/db'
import { FIRST_TIMEOUT_MS, makeCourseWith } from '../src/server/make-course'
import { model } from './ask-model'
import { checkStops, type Ask } from './score'

const COUNT = 20
const FIRST = Number(process.argv[3] ?? 0)
const DATES = ['2027-01-04', '2027-01-09', '2027-01-10', '2027-03-01'] // 월, 토, 일, 공휴일
const HOURS = [[12, 19], [10, 16], [11, 21], [14, 20], [17, 22]]
const TASTES: Taste[][] = [['food', 'cafe'], ['shopping', 'food'], ['culture', 'food', 'cafe']]
const FILE = `measurements/${process.argv[2] ?? 'stage7b'}.jsonl`

type Entry = { index: number; request: CourseRequest; must: string[]; asks: Ask[]; result: Awaited<ReturnType<typeof makeCourseWith>> }

/** 다시 돌려도 같은 곳이 나오게 섞는다. */
const order = (index: number, id: string) => createHash('sha256').update(`${index}-${id}`).digest('hex')

/** 앱이 AI에 묻기 전에 거절하는 묶음은 건너뛴다. */
async function pickMust(request: CourseRequest, count: number, index: number) {
  const names = await listPlaces(AREAS.find(({ id }) => id === request.areaId)!)
  const places = await findPlaces(names.map(({ id }) => id))
  const picked: typeof places = []
  for (const place of places.toSorted((a, b) => order(index, a.id).localeCompare(order(index, b.id)))) {
    if (picked.length < count && !mustProblem(request, [...picked, place])) picked.push(place)
  }
  if (picked.length < count) throw new Error(`${index}번 조건에 넣을 곳이 모자랍니다`)
  return picked
}

mkdirSync('measurements', { recursive: true })
const entries = existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Entry) : []
const helium = model('gemini-helium', 12_500, FIRST_TIMEOUT_MS)
const flash = model('gemini-3.5-flash-lite', 4_500)

for (let index = FIRST; index < FIRST + COUNT; index++) {
  if (entries.some((entry) => entry.index === index)) continue
  const [start, end] = HOURS[index % HOURS.length]
  const request: CourseRequest = {
    areaId: AREAS[index % AREAS.length].id, date: DATES[index % DATES.length], start: start * 60, end: end * 60, tastes: TASTES[index % TASTES.length], note: '',
  }
  const must = await pickMust(request, (index % 3) + 1, index)
  const asks: Ask[] = []
  const result = await makeCourseWith(must.map(({ id }) => id), request, {
    ask: helium(asks), backup: flash(asks), ip: `must-${index}-${Date.now()}`, now: new Date(), salt: 'measure', dailyLimit: 10_000,
  })
  // Helium의 하루 한도는 실제로도 차므로 그대로 잰다.
  if (asks.some(({ model, error }) => model.includes('flash') && /429|quota/i.test(error ?? ''))) {
    console.log('Flash-Lite 한도가 차서 멈춥니다. 이 조건은 기록하지 않습니다')
    break
  }
  const entry: Entry = { index, request, must: must.map(({ id }) => id), asks, result }
  entries.push(entry)
  appendFileSync(FILE, `${JSON.stringify(entry)}\n`)
  console.log(`${index}: ${request.areaId} ${must.map(({ title }) => title).join(', ')} → ${result.ok ? `${result.course.stops.length}곳` : result.message} (${asks.map(({ model, seconds, error }) => `${model} ${seconds.toFixed(1)}초${error ? ' 실패' : ''}`).join(', ')})`)
}
await db.$disconnect()

const made = entries.flatMap(({ index, request, must, result }) => (result.ok ? [{ index, request, must, stops: result.course.stops }] : []))
console.dir({
  measured: entries.length,
  made: made.length,
  mustMissing: made.filter(({ must, stops }) => must.some((id) => !stops.some(({ placeId }) => placeId === id))).map(({ index }) => index),
  violations: made.flatMap(({ index, request, stops }) => checkStops(request, stops).map((problem) => `${index}: ${problem}`)),
  failed: entries.flatMap(({ index, must, result }) => (result.ok ? [] : [`${index} (꼭 갈 곳 ${must.length}곳): ${result.message}`])),
}, { depth: null })
