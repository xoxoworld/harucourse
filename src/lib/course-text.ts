import type { Problem, Stop } from './course'
import { areaAt, AREAS, type Area } from './areas'
import { straightKm, type Point, type Travel } from './travel'

/** 0시부터 지난 분을 "14:30"으로. 자정을 넘으면 "다음날 01:00". */
export function clock(minutes: number) {
  const text = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  if (minutes === 24 * 60) return '24:00'
  return minutes > 24 * 60 ? `다음날 ${text}` : text
}

export function hoursLabel({ hours, restKnown }: Pick<Stop, 'hours' | 'restKnown'>) {
  if (hours === 'unknown') return '영업시간을 확인하세요'
  return restKnown ? '이 시각 영업' : '쉬는 날을 확인하세요'
}

export const isOpen = ({ hours, restKnown }: Pick<Stop, 'hours' | 'restKnown'>) => hours === 'open' && restKnown

/** 모두 확인됐을 때만 "모두"라고 쓴다. */
export function openText(stops: Pick<Stop, 'hours' | 'restKnown'>[]) {
  const open = stops.filter(isOpen).length
  if (!open) return ''
  return open === stops.length ? `${open}곳 모두 가는 시각에 문을 엽니다.` : `${stops.length}곳 중 ${open}곳은 가는 시각에 문을 여는 것을 확인했습니다.`
}

export function stayText(minutes: number) {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return [hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(' ')
}

/** AI는 시각이 정해지기 전에 이유를 쓰고, 그 뒤에 장소가 더해지거나 순서가 바뀐다. 지금 시각·순서와 어긋나면 보여 주지 않는다. */
export function reasonText({ reason, start, end }: { reason: string; start: number; end: number }, { first, last }: { first: boolean; last: boolean }) {
  const wrong = (end <= 17 * 60 && /저녁(?!( 식사)? 전)/.test(reason))
    || ((start >= 15 * 60 || end <= 11 * 60) && /점심(?!( 식사)? 후)/.test(reason))
    || (!last && /마지막|마무리/.test(reason))
    || (!first && /첫 (일정|장소|코스)|(하루|일정|코스)[를을]? .*시작/.test(reason))
  return wrong ? '' : reason
}

export const travelText = ({ mode, minutes, transfers, exact }: Travel) =>
  `${mode === 'walk' ? '걸어서' : '대중교통으로'} ${exact ? '' : '약 '}${minutes}분${transfers ? `, 환승 ${transfers}번` : ''}`

export const courseTitle = (areaId: Area['id']) => `${AREAS.find(({ id }) => id === areaId)!.name} 하루코스`

export const dayText = (date: string) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date))

const DIRECTIONS = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽']
/** 지도를 볼 수 없어도 위치를 알 수 있게 글로 쓴다. */
export function fromStation(point: Point) {
  const area = areaAt(point)
  if (!area) return '고를 수 있는 동네의 역에서 먼 곳입니다.'
  const meters = Math.round(straightKm(area, point) * 100) * 10
  if (!meters) return area.station
  const east = (point.lng - area.lng) * Math.cos((area.lat * Math.PI) / 180)
  const turn = Math.round(Math.atan2(east, point.lat - area.lat) / (Math.PI / 4))
  return `${area.station}에서 ${DIRECTIONS[(turn + 8) % 8]}으로 약 ${meters}m`
}

/** '2026-12-28'을 "12/28까지"로 */
export const untilText = (until: string) => `${until.split('-').slice(1).map(Number).join('/')}까지`

export const savedText = (at: Date) =>
  `${new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(at)}에 저장한 코스입니다. 영업시간은 바뀌었을 수 있으니 가기 전에 한 번 더 확인하세요.`

const WHY: Partial<Record<Problem['reason'], string>> = { closed: ' 그 시각에 영업하지 않습니다.', 'too-late': ' 끝나는 시각을 넘깁니다.' }
export const cannotVisit = (title: string, reason: Problem['reason']) => `${title}에 갈 수 없습니다.${WHY[reason] ?? ''}`

type NamedPoint = { title: string; lat: number; lng: number }
// 카카오맵 주소에서 쉼표와 빗금은 구분 기호다.
const spot = ({ title, lat, lng }: NamedPoint) =>
  `${encodeURIComponent(title.replace(/[,/]+/g, ' ').replace(/\s+/g, ' ').trim())},${lat},${lng}`

export const kakaoPlaceUrl = (place: NamedPoint) => `https://map.kakao.com/link/map/${spot(place)}`

/** 출발지는 카카오맵이 정한다. */
export const kakaoToUrl = (place: NamedPoint) => `https://map.kakao.com/link/to/${spot(place)}`

export const kakaoRouteUrl = (from: NamedPoint, to: NamedPoint, mode: Travel['mode']) =>
  `https://map.kakao.com/link/by/${mode === 'walk' ? 'walk' : 'traffic'}/${spot(from)}/${spot(to)}`
