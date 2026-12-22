import type { Problem, Stop } from './course'
import type { Travel } from './travel'

/** 0시부터 지난 분을 "14:30"으로. 자정을 넘으면 "다음날 01:00". */
export function clock(minutes: number) {
  const text = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  if (minutes === 24 * 60) return '24:00'
  return minutes > 24 * 60 ? `다음날 ${text}` : text
}

export function hoursLabel({ hours, restKnown }: Pick<Stop, 'hours' | 'restKnown'>) {
  if (hours === 'unknown') return '영업시간 미확인'
  return restKnown ? '이 시각 영업' : '휴무일 미확인'
}

const WHY: Partial<Record<Problem['reason'], string>> = { closed: ' 그 시각에 영업하지 않습니다.', 'too-late': ' 끝나는 시각을 넘깁니다.' }
export const cannotVisit = (title: string, reason: Problem['reason']) => `${title}에 갈 수 없습니다.${WHY[reason] ?? ''}`

type NamedPoint = { title: string; lat: number; lng: number }
// 카카오맵 주소에서 쉼표와 빗금은 구분 기호다.
const spot = ({ title, lat, lng }: NamedPoint) =>
  `${encodeURIComponent(title.replace(/[,/]+/g, ' ').replace(/\s+/g, ' ').trim())},${lat},${lng}`

export const kakaoPlaceUrl = (place: NamedPoint) => `https://map.kakao.com/link/map/${spot(place)}`

export const kakaoRouteUrl = (from: NamedPoint, to: NamedPoint, mode: Travel['mode']) =>
  `https://map.kakao.com/link/by/${mode === 'walk' ? 'walk' : 'traffic'}/${spot(from)}/${spot(to)}`
