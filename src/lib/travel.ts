export type Point = { lat: number; lng: number }
/** exact: 카카오에서 찾은 길. 저장하는 코스에는 넣지 않는다. */
export type Travel = { mode: 'walk' | 'transit'; minutes: number; transfers?: number; exact?: true }
export type Route = { minutes: number; transfers: number; path: Point[] }

const EARTH_RADIUS_KM = 6371
const MAX_WALK_MINUTES = 30

export function straightKm(a: Point, b: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

/** 직선거리로 어림한 이동 시간. 화면에는 "약"을 붙인다. */
export function travelBetween(a: Point, b: Point): Travel {
  const km = straightKm(a, b)
  // 길은 직선보다 1.3배 길다고 보고 분당 67m로 걷고, 건널목에 1분을 더한다. 숫자는 카카오의 실제 길과 견줘 정했다(docs/stage8b-result.md).
  const walk = Math.ceil(km && 1 + (km * 1000 * 1.3) / 67)
  if (walk <= MAX_WALK_MINUTES) return { mode: 'walk', minutes: walk }
  return { mode: 'transit', minutes: Math.ceil(18 + km * 4) }
}
