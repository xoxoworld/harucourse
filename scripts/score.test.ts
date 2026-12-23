import { expect, test } from 'vitest'
import type { CourseRequest } from '../src/lib/course-request'
import { BREAK_REASON, type PlannedStop } from '../src/server/plan-course'
import { checkStops, firstAnswer, summarize, type Ask, type Entry } from './score'

// 2027-01-04는 월요일이다.
const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1080, tastes: ['food'], note: '' }
const stop = (placeId: string, start: number, end: number, more: Partial<PlannedStop> = {}): PlannedStop => ({
  placeId, start, end, title: `가게 ${placeId}`, address: '서울', taste: 'food', lat: 37.5446, lng: 127.0557,
  hours: 'open', restKnown: true, travel: null, hoursText: '10:00~22:00', restText: '연중무휴', reason: '', ...more,
})
/** 북쪽으로 약 1km. 걸어서 20분이다. */
const FAR = { lat: 37.5446 + 1 / 111.195 }

test('맞는 코스에는 위반이 없다', () => {
  expect(checkStops(request, [stop('a', 720, 780), stop('b', 800, 860, FAR), stop('c', 900, 1080)])).toEqual([])
})

test.each<[string, PlannedStop[], string]>([
  ['시작 전', [stop('a', 710, 780)], '시작 전에 도착'],
  ['끝 시각 초과', [stop('a', 1000, 1090)], '끝나는 시각 초과'],
  ['같은 곳 두 번', [stop('a', 720, 780), stop('a', 780, 840)], '같은 곳 두 번'],
  ['머무는 시간 14분', [stop('a', 720, 734)], '머무는 시간'],
  ['머무는 시간 181분', [stop('a', 720, 901)], '머무는 시간'],
  ['영업 전', [stop('a', 720, 780, { hoursText: '12:30~22:00' })], '영업시간 밖'],
  ['준비시간에 걸침', [stop('a', 860, 920, { hoursText: '10:00~22:00 (준비시간 15:00~17:00)' })], '영업시간 밖'],
  ['마지막 주문 뒤 도착', [stop('a', 960, 1020, { hoursText: '10:00~18:00 (마지막 주문 15:30)' })], '마지막 주문 뒤 도착'],
  ['쉬는 날', [stop('a', 720, 780, { restText: '매주 월요일' })], '쉬는 날'],
  ['이동 시간보다 짧은 간격', [stop('a', 720, 780), stop('b', 795, 855, FAR)], '이동 시간 부족'],
  ['읽지 못한 글을 open으로 표시', [stop('a', 720, 780, { hoursText: '가게에 문의' })], '영업시간 표시가 다름'],
])('%s은 위반 하나다', (_, stops, problem) => {
  expect(checkStops(request, stops)).toEqual([problem])
})

test('읽지 못한 글을 unknown으로 표시하면 위반이 아니다', () => {
  expect(checkStops(request, [stop('a', 720, 780, { hoursText: '가게에 문의', hours: 'unknown' })])).toEqual([])
})

const pick = (number: number) => ({ number, stayMinutes: 60, reason: '' })
const FIRST = JSON.stringify({ candidates: [] })
const second = (...problems: string[]) => JSON.stringify({ previous: [pick(1)], problems: problems.map((problem) => ({ problem })) })
const ask = (input: string, more: Partial<Ask> = { picks: [pick(1), pick(2)] }): Ask => ({ model: 'flash', input, seconds: 2, ...more })
const BUSY = { error: 'Gemini 호출 실패: 503' }

test('첫 답의 위반은 두 번째 질문의 problems로 센다', () => {
  expect(firstAnswer([ask(FIRST), ask(second('그 시각에 영업하지 않습니다', '후보에 없는 번호입니다'))]))
    .toEqual({ picks: 2, violations: ['그 시각에 영업하지 않습니다', '후보에 없는 번호입니다'], idle: false })
  expect(firstAnswer([ask(FIRST)])).toEqual({ picks: 2, violations: [], idle: false })
})

test('두 번째 질문이 오류여도 첫 답의 위반을 센다', () => {
  expect(firstAnswer([ask(FIRST), ask(second('끝나는 시각을 넘깁니다'), BUSY)])?.violations).toEqual(['끝나는 시각을 넘깁니다'])
})

test('같은 질문을 다른 모델에 다시 물어도 한 번만 센다', () => {
  const again = second('끝나는 시각을 넘깁니다')
  expect(firstAnswer([ask(FIRST, BUSY), ask(FIRST), ask(again, BUSY), ask(again)]))
    .toEqual({ picks: 2, violations: ['끝나는 시각을 넘깁니다'], idle: false })
})

test('시간이 남는 것은 위반이 아니라 idle이다', () => {
  expect(firstAnswer([ask(FIRST), ask(second('14:00에 끝나 300분이 남습니다. 갈 곳을 더 고르거나 더 오래 머뭅니다'))]))
    .toEqual({ picks: 2, violations: [], idle: true })
})

test('답이 없으면 null이다', () => {
  expect(firstAnswer([])).toBeNull()
  expect(firstAnswer([ask(FIRST, BUSY)])).toBeNull()
})

const entry = (asks: Ask[], stops: PlannedStop[], source: 'ai' | 'sample' = 'ai'): Entry =>
  ({ set: 'flash', index: 0, request, asks, result: { source, notice: null, stops, dropped: [] } })

test('묶음을 센다. 예시 코스는 최종 코스에 넣지 않는다', () => {
  const summary = summarize([
    entry([ask(FIRST), ask(second('끝나는 시각을 넘깁니다'))], [stop('a', 720, 780), stop('b', 780, 840, { hours: 'unknown', hoursText: null })]),
    entry([ask(FIRST)], [stop('a', 720, 780), stop('b', 1020, 1090, { reason: BREAK_REASON })]),
    entry([ask(FIRST, BUSY), ask(FIRST, BUSY)], [stop('a', 700, 710)], 'sample'),
  ])
  expect(summary).toEqual({
    conditions: 3,
    aiCourses: { count: 2, of: 3 },
    firstAnswersWrong: { count: 1, of: 2 },
    firstPicksWrong: { count: 1, of: 4 },
    firstIdle: { count: 0, of: 2 },
    firstKinds: { '끝나는 시각을 넘깁니다': 1 },
    finalCoursesWrong: { count: 1, of: 2 },
    finalViolations: { count: 1, of: 4 },
    finalKinds: { '끝나는 시각 초과': 1 },
    unknownHours: { count: 1, of: 4 },
    filledStops: { count: 1, of: 4 },
    endsEarly: { count: 1, of: 2 },
    longTravel: { count: 0, of: 2 },
    callsPerCourse: 1.5,
    seconds: { median: 3, p95: 4 },
    calls: 5,
    models: { flash: { count: 3, of: 5 } },
  })
})

test('잰 것이 없으면 비율이 모두 null이다', () => {
  expect(summarize([])).toEqual({
    conditions: 0, aiCourses: null, firstAnswersWrong: null, firstPicksWrong: null, firstIdle: null, firstKinds: {},
    finalCoursesWrong: null, finalViolations: null, finalKinds: {}, unknownHours: null, filledStops: null, endsEarly: null, longTravel: null,
    callsPerCourse: null, seconds: null, calls: 0, models: {},
  })
})

test('AI 코스가 하나도 없어도 나누지 않는다', () => {
  expect(summarize([entry([ask(FIRST, BUSY)], [], 'sample')]))
    .toMatchObject({ aiCourses: { count: 0, of: 1 }, finalViolations: null, endsEarly: null, callsPerCourse: null, seconds: null })
})

test('이동 시간의 합이 하루의 3분의 1을 넘는 코스를 센다', () => {
  const third = (request.end - request.start) / 3
  const going = (minutes: number) => entry([ask(FIRST)], [stop('a', 720, 780, { travel: null }), stop('b', 780, 840, { travel: { mode: 'transit', minutes } })])
  expect(summarize([going(third), going(third + 1)]).longTravel).toEqual({ count: 1, of: 2 })
})
