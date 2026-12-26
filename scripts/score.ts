/** measure-accuracy.mts의 기록을 채점한다. 앱의 검사를 믿지 않으려고 buildCourse와 travelBetween을 쓰지 않는다. */
import type { CourseRequest } from '../src/lib/course-request'
import { hoursOn } from '../src/lib/hours'
import type { Suggestion } from '../src/server/gemini'
import type { CourseResult } from '../src/server/make-course'
import { BREAK_REASON, COVER_REASON, FILL_REASON, type PlannedStop } from '../src/server/plan-course'

/** AI에게 한 번 물은 것. seconds에 간격을 두느라 기다린 시간은 없다. */
export type Ask = { model: string; input: string; seconds: number; picks?: Suggestion[]; error?: string }
export type Entry = { set: 'flash' | 'live'; index: number; request: CourseRequest; asks: Ask[]; result: CourseResult }

type Point = { lat: number; lng: number }

function travelMinutes(a: Point, b: Point) {
  const north = (b.lat - a.lat) * 111.195
  const east = (b.lng - a.lng) * 111.195 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
  const km = Math.hypot(north, east)
  const walk = Math.ceil(km && 1 + (km * 1300) / 67)
  return walk <= 30 ? walk : Math.ceil(18 + km * 4)
}

function hoursProblem(stop: PlannedStop, date: string) {
  const hours = hoursOn(stop.hoursText, stop.restText, date)
  if ((stop.hours === 'open') !== Boolean(hours)) return '영업시간 표시가 다름'
  if (!hours) return null
  if (!hours.sessions.length) return '쉬는 날'
  const session = hours.sessions.find(({ start, end }) => start <= stop.start && stop.end <= end)
  if (!session) return '영업시간 밖'
  return stop.start > session.lastEntry ? '마지막 주문 뒤 도착' : null
}

/** 최종 코스의 위반 */
export function checkStops(request: CourseRequest, stops: PlannedStop[]): string[] {
  return stops.flatMap((stop, i) => {
    const before = stops[i - 1]
    const stay = stop.end - stop.start
    return [
      stop.start < request.start && '시작 전에 도착',
      stop.end > request.end && '끝나는 시각 초과',
      stops.slice(0, i).some(({ placeId }) => placeId === stop.placeId) && '같은 곳 두 번',
      !(stay >= 15 && stay <= 180) && '머무는 시간',
      // 거리 계산이 달라 올림한 값이 1분 다를 수 있다.
      before && stop.start - before.end < travelMinutes(before, stop) - 1 && '이동 시간 부족',
      hoursProblem(stop, request.date),
    ].filter((problem) => typeof problem === 'string')
  })
}

/** 앱이 다시 물을 때 붙인 problems가 첫 답의 위반이다. */
export function firstAnswer(asks: Ask[]): { picks: number; violations: string[]; idle: boolean } | null {
  const inputs = asks.map(({ input }) => JSON.parse(input) as { previous?: unknown; problems?: { problem: string }[] })
  const picks = asks.find((ask, i) => ask.picks && !inputs[i].previous)?.picks
  if (!picks) return null
  const problems = (inputs.find(({ previous }) => previous)?.problems ?? []).map(({ problem }) => problem)
  const isIdle = (problem: string) => problem.includes('분이 남습니다')
  return { picks: picks.length, violations: problems.filter((problem) => !isIdle(problem)), idle: problems.some(isIdle) }
}

const share = (count: number, of: number) => (of ? { count, of } : null)
const countBy = (values: string[]) =>
  Object.fromEntries([...new Set(values)].map((value) => [value, values.filter((other) => other === value).length]))

function spread(values: number[]) {
  if (!values.length) return null
  const sorted = values.toSorted((a, b) => a - b)
  const half = sorted.length / 2
  return {
    median: (sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  }
}

/** 묶음 하나의 숫자. 나눌 것이 없으면 null. */
export function summarize(entries: Entry[]) {
  const firsts = entries.map(({ asks }) => firstAnswer(asks)).filter((first) => first !== null)
  const firstViolations = firsts.flatMap(({ violations }) => violations)
  const courses = entries.filter(({ result }) => result.source === 'ai')
  const stops = courses.flatMap(({ result }) => result.stops)
  const checked = courses.map(({ request, result }) => checkStops(request, result.stops))
  const asks = entries.flatMap((entry) => entry.asks)
  const courseAsks = courses.flatMap((entry) => entry.asks)
  return {
    conditions: entries.length,
    aiCourses: share(courses.length, entries.length),
    firstAnswersWrong: share(firsts.filter(({ violations }) => violations.length).length, firsts.length),
    firstPicksWrong: share(firstViolations.length, firsts.reduce((sum, { picks }) => sum + picks, 0)),
    firstIdle: share(firsts.filter(({ idle }) => idle).length, firsts.length),
    firstKinds: countBy(firstViolations),
    finalCoursesWrong: share(checked.filter((problems) => problems.length).length, courses.length),
    finalViolations: share(checked.flat().length, stops.length),
    finalKinds: countBy(checked.flat()),
    unknownHours: share(stops.filter(({ hours }) => hours === 'unknown').length, stops.length),
    /** AI가 아니라 코드가 더한 곳 */
    filledStops: share(stops.filter(({ reason }) => [FILL_REASON, BREAK_REASON, COVER_REASON].includes(reason)).length, stops.length),
    endsEarly: share(courses.filter(({ request, result }) => request.end - result.stops.at(-1)!.end > 120).length, courses.length),
    /** 이동 시간의 합이 하루의 3분의 1을 넘는 코스 */
    longTravel: share(courses.filter(({ request, result }) =>
      result.stops.reduce((sum, { travel }) => sum + (travel?.minutes ?? 0), 0) > (request.end - request.start) / 3).length, courses.length),
    callsPerCourse: courses.length ? courseAsks.length / courses.length : null,
    /** AI 코스 하나에서 AI를 기다린 시간의 합 */
    seconds: spread(courses.map((entry) => entry.asks.reduce((sum, { seconds }) => sum + seconds, 0))),
    calls: asks.length,
    /** 모델마다 답한 수와 물은 수 */
    models: Object.fromEntries([...new Set(asks.map(({ model }) => model))].map((model) => {
      const asked = asks.filter((ask) => ask.model === model)
      return [model, share(asked.filter(({ picks }) => picks).length, asked.length)]
    })),
  }
}
