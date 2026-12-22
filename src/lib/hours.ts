import { BUDDHAS_BIRTHDAY, FEAST_DAYS, HOLIDAYS, holidaysKnown } from './holidays'

/** 0시부터 지난 분. 자정을 넘으면 1440보다 크다. */
export type Session = { start: number; end: number; lastEntry: number }
/** sessions가 비어 있으면 쉬는 날. restKnown이 false면 휴무일 정보가 없다. */
export type DayHours = { sessions: Session[]; restKnown: boolean }

type Day = { month: number; dayOfMonth: number; weekday: number; date: string }
type Range = { start: number; end: number }
type Rule = {
  months: Set<number> | null
  weekdays: Set<number> | null
  holiday: boolean
  /** "평일"로 적혀 있어 공휴일에도 맞는지 알 수 없다. */
  workdaysOnly: boolean
  open: Range[]
  breaks: Range[]
  lasts: { time: number; dinner: boolean }[]
}

const DAY = 24 * 60
const WEEK = '일월화수목금토'
const WEEKDAYS = /([일월화수목금토])(?:요일)?(?:\s*~\s*([일월화수목금토])(?:요일)?)?(?![가-힣])/
const SEPARATOR = /[\s[\]()/,·:-]+|및(?=\s)/

/** 붙임표가 요일 범위인지 글머리표인지 가릴 수 없다. */
const WEEKDAY_DASH = /[일월화수목금토](?:요일)?\s*-\s*[일월화수목금토](?:요일)?(?![가-힣])/
/** 이 낱말로만 된 ※ 문구는 영업시간을 바꾸지 않는다. 다른 낱말이 있으면 지우지 않고 미확인이 되게 둔다. */
const HARMLESS_WORDS = /재료|소진|조기|마감|하므로|자세한|(?:사항|내용)은|예약 등|예배 시간은|전화|문의|홈페이지|참조|방문|요망|바람|[시후\s.,]/g

function clean(text: string | null) {
  return (text ?? '')
    .replace(/※([^※\n]*)/g, (note, words: string) => (words.replace(HARMLESS_WORDS, '') ? note : ' '))
    .replace(/[•ㆍ・]/g, '·')
    .replace(/[∼〜～–—]/g, '~')
    .replace(/(\d{1,2}:\d{2})\s*-\s*(?=\d{1,2}:\d{2})/g, '$1~')
    .replace(/\s+/g, ' ')
    .trim()
}

function between(from: number, to: number, size: number, first = 0) {
  const values = new Set<number>()
  for (let value = from; ; value = value + 1 >= size + first ? first : value + 1) {
    values.add(value)
    if (value === to) return values
  }
}

function weekdaysOf(match: string[]) {
  const from = WEEK.indexOf(match[1])
  return between(from, match[2] ? WEEK.indexOf(match[2]) : from, 7)
}

/** 앞에서부터 아는 조각만 읽는다. 모르는 글자가 나오면 false. */
function scan(text: string, tokens: [RegExp, (match: string[]) => void][]) {
  let rest = text
  while (rest) {
    const token = tokens.find(([pattern]) => rest.search(pattern) === 0)
    if (!token) return false
    const match = rest.match(token[0])!
    token[1](match)
    rest = rest.slice(match[0].length)
  }
  return true
}

const dateAfter = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()
const isWorkday = (date: string) => !(date in HOLIDAYS) && ![0, 6].includes(weekdayOf(date))

/** "쉬는 요일이 공휴일이면 연다"는 단서. 뒤에 "그 다음"이 있으면 대신 다음 평일에 쉰다. */
const HOLIDAY_SWAP = new RegExp(
  '(?:※|\\()\\s*단,?\\s*(?:' +
    '(?:정기휴일|([일월화수목금토])요일)이 공휴일(?: 및 대체공휴일)?(?:인|과 겹칠) 경우(?:에는|에)?\\s*(?:정상\\s*)?(?:개방|개장|개관|영업|운영)' +
    '(?:하며,?\\s*그 다음(?:의)? 첫 ?번째 (?:평일|비공휴일)(?:에 휴관|에 휴무|이 정기휴일임?))?' +
    '|공휴일이 ([일월화수목금토])요일인 경우 (그 다음 ?날) 휴무' +
  ')\\)?\\.?$',
)

/** 쉬는 요일이 공휴일과 겹치면 열고, "그 다음"이 있으면 대신 쉰다. 언제 쉬는지 모르면 null. */
function closedWithSwap(weekly: Set<number>, date: string, swap: RegExpMatchArray): boolean | null {
  const named = swap[1] ?? swap[2]
  if (named && (weekly.size !== 1 || !weekly.has(WEEK.indexOf(named)))) return null
  if (weekly.has(weekdayOf(date)) && !(date in HOLIDAYS)) return true
  if (!swap[0].includes('다음')) return false

  const nextDay = swap[3] !== undefined
  if (!isWorkday(date) && !nextDay) return false
  for (let before = dateAfter(date, -1); !isWorkday(before); before = dateAfter(before, -1)) {
    if (before in HOLIDAYS && weekly.has(weekdayOf(before))) {
      // "다음날"이 또 쉬는 날이면 그날 쉬는지, 연휴가 끝나고 쉬는지 알 수 없다.
      return !nextDay || (isWorkday(date) && before === dateAfter(date, -1)) || null
    }
  }
  return false
}

/** 그날 쉬는지. 글을 읽지 못하면 null. */
function closedOn(rest: string, day: Day): boolean | null {
  const swap = rest.match(HOLIDAY_SWAP)
  if (swap && !holidaysKnown(day.date)) return null
  const text = swap ? rest.replace(swap[0], '').trim() : rest
  if (!text) return false
  if (WEEKDAY_DASH.test(text)) return null
  const weekly = new Set<number>()
  let closed = false
  let known = true
  let nths: number[] = []
  let nthsUsed = false
  const addNth = (nth: number) => {
    if (nthsUsed) nths = []
    nthsUsed = false
    nths.push(nth)
  }
  const holidayRule = (matches: () => boolean) => {
    if (!holidaysKnown(day.date)) known = false
    else if (matches()) closed = true
  }
  const nthOfMonth = Math.ceil(day.dayOfMonth / 7)
  const lastDate = new Date(Date.UTC(Number(day.date.slice(0, 4)), day.month, 0)).getUTCDate()
  const isLast = day.dayOfMonth + 7 > lastDate
  const LAST = -1

  const understood = scan(text, [
    [/연중\s*무휴|없음|(?:정기\s*)?(?:휴무(?!일)|휴관(?!일)|휴점)|개교기념일(?=\s*\(\s*\d)/, () => {}],
    [/매주/, () => { nths = [] }],
    [/매[월달]/, () => { nths = [] }],
    [/(첫|둘|셋|넷|다섯)째\s*주?/, ([, word]) => { addNth(['첫', '둘', '셋', '넷', '다섯'].indexOf(word) + 1) }],
    [/([1-5])(?:번째\s*주?|(?=[\s,\d]*번째))/, ([, nth]) => { addNth(Number(nth)) }],
    [/마지막\s*주?/, () => { addNth(LAST) }],
    [/(\d{1,2})월\s*(\d{1,2})일/, ([, month, date]) => {
      if (Number(month) === day.month && Number(date) === day.dayOfMonth) closed = true
    }],
    [/신정/, () => { if (day.month === 1 && day.dayOfMonth === 1) closed = true }],
    [/(?:설날?\s*[·,/및]?\s*추석|명절|설날?|추석)(\s*당일)?(?:\s*연휴)?/, ([phrase, feastOnly]) =>
      holidayRule(() => {
        const holiday = HOLIDAYS[day.date]
        const named = (holiday === '설날' && /설|명절/.test(phrase)) || (holiday === '추석' && /추석|명절/.test(phrase))
        return named && (!feastOnly || FEAST_DAYS.includes(day.date))
      })],
    [/부처님\s*오신\s*날|석가탄신일/, () => holidayRule(() => day.date === BUDDHAS_BIRTHDAY)],
    [/크리스마스|성탄절/, () => { if (day.month === 12 && day.dayOfMonth === 25) closed = true }],
    [/(?:(?:법정|임시|대체)\s*)?공휴일/, () => holidayRule(() => day.date in HOLIDAYS)],
    [/주말/, () => { weekly.add(0).add(6) }],
    [WEEKDAYS, (match) => {
      if (nths.length && nthsUsed) known = false
      nthsUsed = true
      if (!nths.length) weekdaysOf(match).forEach((weekday) => weekly.add(weekday))
      else if (weekdaysOf(match).has(day.weekday) && (nths.includes(nthOfMonth) || (nths.includes(LAST) && isLast))) closed = true
    }],
    [SEPARATOR, () => {}],
  ])
  const weeklyClosed = swap ? closedWithSwap(weekly, day.date, swap) : weekly.has(day.weekday)
  if (!understood) return null
  if (closed || weeklyClosed) return true
  return known && weeklyClosed === false ? false : null
}

function readRules(text: string): Rule[] | null {
  if (WEEKDAY_DASH.test(text)) return null
  const rules: Rule[] = []
  let months: Rule['months'] = null
  let weekdays: Rule['weekdays'] = null
  let holiday = false
  let workdaysOnly = false
  let monthHeadings = 0
  let monthsInHeading = false
  let inHeading = true
  let kind: 'open' | 'break' | 'last' = 'open'
  let dinner = false
  let broken = false

  const heading = () => {
    if (inHeading) return
    weekdays = null
    holiday = false
    workdaysOnly = false
    monthsInHeading = false
    inHeading = true
    kind = 'open'
  }
  const rule = () => {
    if (inHeading) {
      rules.push({ months, weekdays, holiday, workdaysOnly, open: [], breaks: [], lasts: [] })
      inHeading = false
    }
    return rules[rules.length - 1]
  }
  const addWeekdays = (days: Iterable<number>) => {
    heading()
    // 달 제목이 여러 번 나온 뒤의 요일은 어느 달에 걸리는지 알 수 없다.
    if (monthHeadings > 1 && !monthsInHeading) broken = true
    weekdays = new Set([...(weekdays ?? []), ...days])
  }
  const minutes = (hour: string, minute: string) => {
    const value = Number(hour) * 60 + Number(minute)
    if (value > DAY || Number(minute) > 59) broken = true
    return value
  }

  const understood = scan(text, [
    [/(?:[하동]절기\s*)?\(?(\d{1,2})월\s*~\s*(\d{1,2})월\)?/, ([, from, to]) => {
      if (!inHeading) months = null
      heading()
      if (!monthsInHeading) monthHeadings += 1
      monthsInHeading = true
      if (![from, to].every((month) => Number(month) >= 1 && Number(month) <= 12)) broken = true
      else months = new Set([...(months ?? []), ...between(Number(from), Number(to), 12, 1)])
    }],
    [/(\d{1,2}):(\d{2})\s*~\s*(?:익일|다음\s*날)?\s*(\d{1,2}):(\d{2})(?:\s*\(익일\))?/, ([, h1, m1, h2, m2]) => {
      const start = minutes(h1, m1)
      const end = minutes(h2, m2)
      const range = { start, end: end <= start ? end + DAY : end }
      if (kind === 'last') broken = true
      else rule()[kind === 'open' ? 'open' : 'breaks'].push(range)
      kind = 'open'
    }],
    [/(\d{1,2}):(\d{2})/, ([, hour, minute]) => {
      if (kind === 'last') rule().lasts.push({ time: minutes(hour, minute), dinner })
      else broken = true
    }],
    [/24시간(?:\s*(?:영업|운영))?|상시(?:\s*(?:개방|영업|운영))?/, () => rule().open.push({ start: 0, end: DAY })],
    [/준비\s*시간|휴게\s*시간|점심\s*시간|브레이크\s*타임|B\.T\.?/, () => { kind = 'break' }],
    [/(?:(점심|저녁)\s*)?(?:마지막\s*(?:주문|입장)|라스트\s*오더|입장\s*마감|주문\s*마감|L\.O\.?)/, ([, meal]) => { kind = 'last'; dinner = meal === '저녁' }],
    [/(?:영업|운영|이용)\s*시간|연중\s*무휴/, () => {}],
    [/매일/, heading],
    [/평일/, () => { addWeekdays([1, 2, 3, 4, 5]); workdaysOnly = true }],
    [/주말/, () => addWeekdays([0, 6])],
    [/(?:법정\s*)?공휴일/, () => { addWeekdays([]); holiday = true }],
    [WEEKDAYS, (match) => addWeekdays(weekdaysOf(match))],
    [SEPARATOR, () => {}],
  ])
  // 시간 뒤에 붙은 제목("11:00~20:00 (월~토)")은 규칙 없이 끝나거나 다음 시간에 잘못 붙는다.
  const headingsFollowTimes = inHeading || (rules.some((r) => r.weekdays) && rules.some((r) => !r.weekdays))
  // 마지막 제목에만 있는 준비시간과 마지막 주문은 모든 요일에 걸리는 것일 수 있다.
  const last = rules.at(-1)
  const others = rules.slice(0, -1)
  const onlyInLast = (key: 'breaks' | 'lasts') => others.length > 0 && !!last?.[key].length && !others.some((r) => r[key].length)
  if (!understood || broken || headingsFollowTimes || onlyInLast('breaks') || onlyInLast('lasts')) return null
  return rules
}

/** 그날 맞는 규칙 하나. 쉬는 날이면 'closed', 고를 수 없으면 null. */
function pickRule(all: Rule[], day: Day): Rule | 'closed' | null {
  const hasHolidayRule = all.some((rule) => rule.holiday)
  if (hasHolidayRule && !holidaysKnown(day.date)) return null
  const rules = all.filter((rule) => !rule.months || rule.months.has(day.month))
  if (!rules.length) return null

  const forHoliday = day.date in HOLIDAYS ? rules.filter((rule) => rule.holiday) : []
  const forWeekday = rules.filter((rule) => rule.weekdays?.has(day.weekday))
  const everyDay = rules.filter((rule) => !rule.weekdays)
  const candidates = [forHoliday, forWeekday, everyDay].find((group) => group.length)
  if (!candidates) return 'closed'
  if (day.date in HOLIDAYS && candidates.some((rule) => rule.workdaysOnly && !rule.holiday)) return null
  return candidates.length === 1 ? candidates[0] : null
}

function sessionsOf({ open, breaks, lasts }: Rule): Session[] | null {
  if (!open.length) return null
  const sorted = open.toSorted((a, b) => a.start - b.start)
  if (sorted.some((range, i) => i > 0 && range.start < sorted[i - 1].end)) return null

  let sessions: Session[] = sorted.map((range) => ({ ...range, lastEntry: range.end }))
  for (const rest of breaks) {
    const index = sessions.findIndex((session) => session.start < rest.start && rest.end < session.end)
    if (index < 0) return null
    const { start, end } = sessions[index]
    sessions = sessions.toSpliced(index, 1,
      { start, end: rest.start, lastEntry: rest.start },
      { start: rest.end, end, lastEntry: end })
  }
  for (const last of lasts) {
    if (last.dinner && breaks.some((rest) => last.time <= rest.start)) return null
    const session = [last.time, last.time + DAY]
      .map((time) => ({ time, found: sessions.find(({ start, end }) => start <= time && time <= end) }))
      .find(({ found }) => found)
    if (!session?.found) return null
    session.found.lastEntry = Math.min(session.found.lastEntry, session.time)
  }
  return sessions
}

/**
 * 방문일(YYYY-MM-DD)의 영업시간. 글에 읽지 못한 부분이 하나라도 있으면 추측하지 않고 null.
 * shortcut: 전날 밤에서 이어지는 새벽 영업은 보지 않는다, 0시~6시에 시작하는 코스를 만들게 되면 더한다.
 */
export function hoursOn(hoursText: string | null, restText: string | null, date: string): DayHours | null {
  const day: Day = {
    date,
    month: Number(date.slice(5, 7)),
    dayOfMonth: Number(date.slice(8, 10)),
    weekday: weekdayOf(date),
  }
  const rest = clean(restText)
  const closed = closedOn(rest, day)
  if (closed) return { sessions: [], restKnown: true }
  if (closed === null) return null

  const rules = readRules(clean(hoursText))
  const rule = rules && pickRule(rules, day)
  if (!rule) return null
  const sessions = rule === 'closed' ? [] : sessionsOf(rule)
  return sessions && { sessions, restKnown: rest !== '' }
}
