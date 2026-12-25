import { z } from 'zod'

export const REPORT_KINDS = { closed: '문을 닫았어요', hours: '영업시간이 달라요', location: '위치가 달라요' } as const
export type ReportKind = keyof typeof REPORT_KINDS

/** 팝업의 번호는 숫자가 아니다. 팝업은 등록한 사람이 직접 고치므로 받지 않는다. */
export const reportSchema = z.object({ placeId: z.string().regex(/^\d{1,20}$/), kind: z.enum(Object.keys(REPORT_KINDS) as ReportKind[]) })
