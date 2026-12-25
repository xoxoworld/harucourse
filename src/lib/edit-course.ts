import type { PlannedStop } from '../server/plan-course'
import { buildCourse, type Problem } from './course'
import type { Point, Travel } from './travel'

export type EditPlace = Pick<PlannedStop, 'placeId' | 'title' | 'address' | 'taste' | 'lat' | 'lng' | 'hoursText' | 'restText' | 'reason' | 'until' | 'photo'> & {
  stayMinutes: number
}

export const toEditPlace = ({ placeId, title, address, taste, lat, lng, hoursText, restText, reason, until, photo, start, end }: PlannedStop): EditPlace =>
  ({ placeId, title, address, taste, lat, lng, hoursText, restText, reason, until, photo, stayMinutes: end - start })

/** 순서대로 시각을 다시 매긴다. 한 곳이라도 갈 수 없으면 조용히 빼지 않고 이유를 돌려준다. */
export function reschedule(
  input: { date: string; start: number; end: number },
  places: EditPlace[],
  travelOf?: (from: Point, to: Point) => Travel,
): { ok: true; stops: PlannedStop[] } | { ok: false; title: string; reason: Problem['reason'] } {
  const { stops, problems } = buildCourse({ ...input, travelOf, places: places.map((place) => ({ ...place, id: place.placeId })) }, places)
  const byId = new Map(places.map((place) => [place.placeId, place]))
  if (problems.length) return { ok: false, title: byId.get(problems[0].placeId)!.title, reason: problems[0].reason }
  return {
    ok: true,
    stops: stops.map((stop) => {
      const { title, address, taste, lat, lng, hoursText, restText, reason, until, photo } = byId.get(stop.placeId)!
      return { ...stop, title, address, taste, lat, lng, hoursText, restText, reason, until, photo }
    }),
  }
}

export function move<T>(items: T[], index: number, by: -1 | 1): T[] {
  const moved = [...items]
  moved.splice(index + by, 0, ...moved.splice(index, 1))
  return moved
}
