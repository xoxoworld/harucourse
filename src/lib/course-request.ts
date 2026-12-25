import { z } from 'zod'
import { AREAS, type Area } from './areas'

// zod는 더 빠른 검사기를 만들 수 있는지 eval로 시험한다. 보안 정책이 막아 브라우저에 문제로 남으므로 시험하지 않게 한다.
z.config({ jitless: true })

export const TASTES = ['shopping', 'food', 'cafe', 'culture', 'popup'] as const
export type Taste = (typeof TASTES)[number]
export const TASTE_NAMES: Record<Taste, string> = { shopping: '쇼핑', food: '맛집', cafe: '카페', culture: '전시·명소', popup: '팝업' }

export const FIRST_START = 10 * 60
export const LAST_END = 24 * 60
export const TIME_STEP = 30
export const MAX_DAYS_AHEAD = 90
export const MAX_NOTE = 100
export const MAX_MUST = 3
export const MIN_LENGTH = 3 * 60
export const MAX_LENGTH = 12 * 60

/** 시각은 0시부터 지난 분. must는 꼭 갈 곳의 장소 번호 */
export type CourseRequest = { areaId: Area['id']; date: string; start: number; end: number; tastes: Taste[]; note: string; must?: string[] }

/** 예시 코스의 조건. 동네와 날짜만 달라 주소 하나로 부른다. */
export const sampleRequest = (areaId: Area['id'], date: string): CourseRequest => ({ areaId, date, start: 12 * 60, end: 19 * 60, tastes: ['food', 'cafe', 'culture'], note: '' })
export const sampleUrl = ({ areaId, date }: CourseRequest) => `/api/courses/sample/${areaId}/${date}`

const DAY_MS = 86_400_000
/** 서울은 서머타임이 없어 늘 UTC+9다. */
const seoulTime = (now: Date) => new Date(now.getTime() + 9 * 3_600_000)

/** 고를 수 있는 첫날과 마지막 날 */
export function dateRange(now: Date) {
  const today = seoulTime(now).toISOString().slice(0, 10)
  return { first: today, last: new Date(Date.parse(today) + MAX_DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10) }
}

/** 그날 고를 수 있는 가장 이른 시작 시각. 오늘이면 지금보다 늦은 다음 칸이다. */
export function earliestStart(date: string, now: Date) {
  if (date !== dateRange(now).first) return FIRST_START
  const seoul = seoulTime(now)
  return Math.max(FIRST_START, Math.ceil((seoul.getUTCHours() * 60 + seoul.getUTCMinutes()) / TIME_STEP) * TIME_STEP)
}

const time = z.number('시각을 골라 주세요').int('시각은 30분 단위로 골라 주세요').min(FIRST_START, '시각은 10시부터 고를 수 있습니다')
  .max(LAST_END, '시각은 24시까지 고를 수 있습니다').multipleOf(TIME_STEP, '시각은 30분 단위로 골라 주세요')

const schema = (now: Date, started: boolean) => {
  const { first, last } = dateRange(now)
  return z
    .object({
      areaId: z.enum(AREAS.map((area) => area.id), '동네를 골라 주세요'),
      date: z.iso.date('날짜를 확인해 주세요').refine((date) => date >= first && date <= last, `날짜는 오늘부터 ${MAX_DAYS_AHEAD}일 안에서 골라 주세요`),
      start: time,
      end: time,
      tastes: z.array(z.enum(TASTES, '취향을 확인해 주세요'), '취향을 골라 주세요').min(1, '취향을 하나 이상 골라 주세요')
        .refine((tastes) => new Set(tastes).size === tastes.length, '취향이 겹칩니다'),
      note: z.string('요청을 확인해 주세요').trim().max(MAX_NOTE, `요청은 ${MAX_NOTE}자까지 쓸 수 있습니다`),
      must: z.array(z.string().regex(/^\d{1,20}$/, '꼭 갈 곳을 확인해 주세요'), '꼭 갈 곳을 확인해 주세요').max(MAX_MUST, `꼭 갈 곳은 ${MAX_MUST}곳까지 넣을 수 있습니다`)
        .refine((must) => new Set(must).size === must.length, '꼭 갈 곳이 겹칩니다').optional(),
    }, '조건을 확인해 주세요')
    .refine(({ start, end }) => end - start >= MIN_LENGTH && end - start <= MAX_LENGTH, '시각은 3시간에서 12시간 사이로 골라 주세요')
    .refine(({ date, start }) => started || start >= earliestStart(date, now), '이미 지난 시각입니다. 시작 시각을 늦춰 주세요')
}

/** started: 이미 만든 코스를 고치는 중이라 시작 시각이 지났어도 된다. */
export function parseCourseRequest(
  input: unknown,
  now: Date,
  { started = false } = {},
): { ok: true; value: CourseRequest } | { ok: false; message: string } {
  const result = schema(now, started).safeParse(input)
  return result.success ? { ok: true, value: result.data } : { ok: false, message: result.error.issues[0].message }
}
