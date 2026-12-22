import { FEAST_DAYS, HOLIDAYS, holidaysKnown } from './holidays'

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
  open: Range[]
  breaks: Range[]
  lasts: number[]
}

const DAY = 24 * 60
const WEEK = '일월화수목금토'
const WEEKDAYS = /([일월화수목금토])(?:요일)?(?:\s*~\s*([일월화수목금토])(?:요일)?)?(?![가-힣])/
const SEPARATOR = /[\s[\]()/,·:-]+/

function clean(text: string | null) {
  return (text ?? '')
    .replace(/<[^>]*>|&nbsp;/g, ' ')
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

/** 그날 쉬는지. 글을 읽지 못하면 null. */
function closedOn(text: string, day: Day): boolean | null {
  if (!text) return false
  let closed = false
  let known = true
  let nths: number[] = []
  const holidayRule = (matches: () => boolean) => {
    if (!holidaysKnown(day.date)) known = false
    else if (matches()) closed = true
  }
  const nthOfMonth = Math.ceil(day.dayOfMonth / 7)
  const lastDate = new Date(Date.UTC(Number(day.date.slice(0, 4)), day.month, 0)).getUTCDate()
  const isLast = day.dayOfMonth + 7 > lastDate
  const LAST = -1

  const understood = scan(text, [
    [/연중\s*무휴|없음|휴무|휴관|휴점/, () => {}],
    [/매주/, () => { nths = [] }],
    [/매[월달]/, () => { nths = [] }],
    [/(첫|둘|셋|넷|다섯)째\s*주?/, ([, word]) => { nths.push(['첫', '둘', '셋', '넷', '다섯'].indexOf(word) + 1) }],
    [/마지막\s*주?/, () => { nths.push(LAST) }],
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
    [/(?:법정\s*)?공휴일/, () => holidayRule(() => day.date in HOLIDAYS)],
    [WEEKDAYS, (match) => {
      const nthMatches = !nths.length || nths.includes(nthOfMonth) || (nths.includes(LAST) && isLast)
      if (weekdaysOf(match).has(day.weekday) && nthMatches) closed = true
    }],
    [SEPARATOR, () => {}],
  ])
  return understood && (closed || known) ? closed : null
}

/** 재료 소진, 문의 안내처럼 시간을 바꾸지 않는 ※ 문구만 지운다. */
function dropHarmlessNotes(text: string) {
  return text.replace(/※[^※]*/g, (note) => {
    const harmless = /조기\s*마감|전화\s*문의|홈페이지\s*참조/.test(note)
    const changesHours = /\d|상이|변[동경]|[일월화수목금토]요일|주말|평일|휴일|공연|전시|점포|매장|준비/.test(note)
    return harmless && !changesHours ? ' ' : note
  }).trim()
}

function readRules(text: string): Rule[] | null {
  const rules: Rule[] = []
  let months: Rule['months'] = null
  let weekdays: Rule['weekdays'] = null
  let holiday = false
  let inHeading = true
  let kind: 'open' | 'break' | 'last' = 'open'
  let broken = false

  const heading = () => {
    if (inHeading) return
    weekdays = null
    holiday = false
    inHeading = true
    kind = 'open'
  }
  const rule = () => {
    if (inHeading) {
      rules.push({ months, weekdays, holiday, open: [], breaks: [], lasts: [] })
      inHeading = false
    }
    return rules[rules.length - 1]
  }
  const addWeekdays = (days: Iterable<number>) => {
    heading()
    weekdays = new Set([...(weekdays ?? []), ...days])
  }
  const minutes = (hour: string, minute: string) => {
    const value = Number(hour) * 60 + Number(minute)
    if (value > DAY || Number(minute) > 59) broken = true
    return value
  }

  const understood = scan(text, [
    [/(?:[하동]절기\s*)?\(?(\d{1,2})월\s*~\s*(\d{1,2})월\)?/, ([, from, to]) => {
      heading()
      if (![from, to].every((month) => Number(month) >= 1 && Number(month) <= 12)) broken = true
      else months = between(Number(from), Number(to), 12, 1)
    }],
    [/(\d{1,2}):(\d{2})\s*~\s*(?:익일|다음\s*날)?\s*(\d{1,2}):(\d{2})/, ([, h1, m1, h2, m2]) => {
      const start = minutes(h1, m1)
      const end = minutes(h2, m2)
      const range = { start, end: end <= start ? end + DAY : end }
      if (kind === 'last') broken = true
      else rule()[kind === 'open' ? 'open' : 'breaks'].push(range)
      kind = 'open'
    }],
    [/(\d{1,2}):(\d{2})/, ([, hour, minute]) => {
      if (kind === 'last') rule().lasts.push(minutes(hour, minute))
      else broken = true
    }],
    [/24시간(?:\s*(?:영업|운영))?|상시(?:\s*(?:개방|영업|운영))?/, () => rule().open.push({ start: 0, end: DAY })],
    [/준비\s*시간|휴게\s*시간|브레이크\s*타임/, () => { kind = 'break' }],
    [/(?:(?:점심|저녁)\s*)?(?:마지막\s*(?:주문|입장)|라스트\s*오더|입장\s*마감|주문\s*마감)/, () => { kind = 'last' }],
    [/(?:영업|운영|이용)\s*시간|연중\s*무휴/, () => {}],
    [/매일/, heading],
    [/평일/, () => addWeekdays([1, 2, 3, 4, 5])],
    [/주말/, () => addWeekdays([0, 6])],
    [/(?:법정\s*)?공휴일/, () => { addWeekdays([]); holiday = true }],
    [WEEKDAYS, (match) => addWeekdays(weekdaysOf(match))],
    [SEPARATOR, () => {}],
  ])
  return understood && !broken && rules.length ? rules : null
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
    const session = [last, last + DAY]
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
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
  }
  const rest = clean(restText)
  const closed = closedOn(rest, day)
  if (closed) return { sessions: [], restKnown: true }
  if (closed === null) return null

  const rules = readRules(dropHarmlessNotes(clean(hoursText)))
  const rule = rules && pickRule(rules, day)
  if (!rule) return null
  const sessions = rule === 'closed' ? [] : sessionsOf(rule)
  return sessions && { sessions, restKnown: rest !== '' }
}
