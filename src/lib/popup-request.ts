/** 날짜는 YYYY-MM-DD, 시각은 0시부터 지난 분 */
export type PopupInput = {
  title: string; lat: number; lng: number; firstDay: string; lastDay: string
  opens: number | null; closes: number | null; url: string | null
}

export const MAX_TITLE = 40
export const NO_PLACE = '지도에서 위치를 골라 주세요.'
