import { z } from 'zod'
import { AREAS } from './areas'
import { dateRange, earliestStart, FIRST_START, LAST_END, MAX_DAYS_AHEAD, MAX_LENGTH, MAX_MUST, MAX_NOTE, MIN_LENGTH, TASTES, TIME_STEP, type CourseRequest } from './course-request'

// 화면에서는 가져다 쓰지 않는다. zod가 딸려 가 첫 화면이 늦어진다.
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
