import type { Area } from './areas'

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
