import type { CourseRequest } from '../lib/course-request'
import { reschedule, type EditPlace } from '../lib/edit-course'
import type { KeptPlace } from '../lib/edit-request'
import { findCandidates, findPlaces, type Candidate } from './candidates'

const MAX_FOUND = 3

const toEditPlace = ({ id, ...place }: Candidate, stayMinutes: number): EditPlace => ({ ...place, placeId: id, stayMinutes, reason: '' })

/** 그 자리에 넣어도 뒤 일정까지 지킬 수 있는 곳을 덜 이동하는 순서로 준다. */
export async function findAlternatives(
  { request, start, places, index, userId }: { request: CourseRequest; start: number; places: KeptPlace[]; index: number; userId?: string | null },
): Promise<EditPlace[]> {
  const known = await findPlaces(places.map(({ placeId }) => placeId), userId ? { userId, date: request.date } : undefined)
  // 정보가 없어진 곳은 null이다. 빼고 계산해야 여러 곳이 없어져도 한 자리씩 바꿀 수 있다.
  const current = places.map(({ placeId, stayMinutes }) => {
    const place = known.find(({ id }) => id === placeId)
    return place ? toEditPlace(place, stayMinutes) : null
  })
  const taste = current[index]?.taste
  const candidates = await findCandidates({ ...request, tastes: taste ? [taste] : request.tastes }, { userId })

  return candidates
    .filter(({ id }) => !places.some(({ placeId }) => placeId === id))
    .flatMap((candidate) => {
      const place = toEditPlace(candidate, places[index].stayMinutes)
      const result = reschedule({ date: request.date, start, end: request.end }, current.with(index, place).filter((each) => each !== null))
      return result.ok ? [{ place, minutes: result.stops.reduce((sum, { travel }) => sum + (travel?.minutes ?? 0), 0) }] : []
    })
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, MAX_FOUND)
    .map(({ place }) => place)
}
