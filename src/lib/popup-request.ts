import { z } from 'zod'
import { areaAt } from './areas'
import { dateRange, TIME_STEP } from './course-request'

/** 날짜는 YYYY-MM-DD, 시각은 0시부터 지난 분 */
export type PopupInput = {
  title: string; lat: number; lng: number; firstDay: string; lastDay: string
  opens: number | null; closes: number | null; url: string | null
}

export const MAX_TITLE = 40
const MAX_URL = 500

const NAME = `이름을 1~${MAX_TITLE}자로 써 주세요. 주소와 < 기호는 쓸 수 없습니다.`
const DAY = '날짜를 확인해 주세요.'
const LINK = '링크는 http나 https로 시작하는 주소만 쓸 수 있습니다.'
export const NO_PLACE = '지도에서 위치를 골라 주세요.'

const time = z.number('시각을 확인해 주세요.').int('시각을 확인해 주세요.').min(0, '시각을 확인해 주세요.')
  .max(24 * 60, '시각을 확인해 주세요.').multipleOf(TIME_STEP, '시각을 확인해 주세요.').nullable()

const schema = (today: string) => z
  .object({
    title: z.string(NAME).trim().min(1, NAME).max(MAX_TITLE, NAME).refine((title) => !/http|</i.test(title), NAME),
    lat: z.number(NO_PLACE),
    lng: z.number(NO_PLACE),
    firstDay: z.iso.date(DAY),
    lastDay: z.iso.date(DAY),
    opens: time,
    closes: time,
    url: z.string(LINK).trim().max(MAX_URL, LINK).refine((url) => !url || (/^https?:\/\//i.test(url) && URL.canParse(url)), LINK)
      .transform((url) => url || null).nullable(),
  }, '팝업을 확인해 주세요.')
  .refine(({ firstDay, lastDay }) => firstDay <= lastDay, '끝나는 날이 시작하는 날보다 빠릅니다.')
  .refine(({ lastDay }) => lastDay >= today, '이미 끝난 팝업입니다.')
  .refine(({ opens, closes }) => (opens === null) === (closes === null), '여는 시각과 닫는 시각을 모두 골라 주세요.')
  .refine(({ opens, closes }) => opens === null || closes === null || opens < closes, '닫는 시각을 여는 시각보다 늦게 골라 주세요.')
  .refine((point) => areaAt(point), '고를 수 있는 동네의 역에서 먼 곳입니다. 더 가까운 곳을 골라 주세요.')

export function parsePopup(input: unknown, now: Date): { ok: true; value: PopupInput } | { ok: false; message: string } {
  const result = schema(dateRange(now).first).safeParse(input)
  return result.success ? { ok: true, value: result.data } : { ok: false, message: result.error.issues[0].message }
}
