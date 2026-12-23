import { straightKm, type Point } from './travel'

/** 0단계에서 확인한 동네. 좌표는 역의 것이다. */
export const AREAS = [
  { id: 'seongsu', name: '성수', station: '성수역', lat: 37.5446, lng: 127.0557 },
  { id: 'hongdae', name: '홍대', station: '홍대입구역', lat: 37.5568, lng: 126.9237 },
  { id: 'jongno', name: '종로', station: '종로3가역', lat: 37.5716, lng: 126.9919 },
] as const

export type Area = (typeof AREAS)[number]

/** 역에서 이 안에 있는 곳만 코스에 넣는다. */
export const RADIUS_KM = 1

export const areaAt = (point: Point): Area | undefined => AREAS.find((area) => straightKm(area, point) <= RADIUS_KM)
