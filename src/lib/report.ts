export const REPORT_KINDS = { closed: '문을 닫았어요', hours: '영업시간이 달라요', location: '위치가 달라요' } as const
export type ReportKind = keyof typeof REPORT_KINDS
