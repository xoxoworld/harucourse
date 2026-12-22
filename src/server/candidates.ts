import { AREAS } from '../lib/areas'
import type { CoursePlace } from '../lib/course'
import type { CourseRequest, Taste } from '../lib/course-request'
import { hoursOn } from '../lib/hours'
import { straightKm } from '../lib/travel'
import { db } from './db'

export type Candidate = CoursePlace & { taste: Taste; address: string }

const RADIUS_KM = 1
const PER_TASTE = 20

function tasteOf({ typeId, categoryCode }: { typeId: number; categoryCode: string }): Taste {
  if (categoryCode.startsWith('FD05')) return 'cafe'
  if (typeId === 39) return 'food'
  return typeId === 38 ? 'shopping' : 'culture'
}

/** 그날 그 시간에 갈 수 있는 곳을 취향마다 섞어서 고른다. */
export async function findCandidates(request: CourseRequest, random: () => number = Math.random): Promise<Candidate[]> {
  const area = AREAS.find(({ id }) => id === request.areaId)!
  const places = await db.place.findMany({ where: { gone: false }, orderBy: { contentId: 'asc' } })

  const open = places
    .filter((place) => straightKm(area, place) <= RADIUS_KM)
    .map((place) => {
      // 정보가 바뀐 뒤 상세를 다시 받지 못했으면 옛 영업시간을 믿지 않는다.
      const fresh = place.detailModifiedTime === place.modifiedTime
      const candidate: Candidate = {
        id: place.contentId,
        title: place.title,
        address: place.address,
        lat: place.lat,
        lng: place.lng,
        taste: tasteOf(place),
        hoursText: fresh ? place.hoursText : null,
        restText: fresh ? place.restText : null,
      }
      return { candidate, hours: hoursOn(candidate.hoursText, candidate.restText, request.date), order: random() }
    })
    .filter(({ hours }) => !hours || hours.sessions.some(({ start, end }) => start < request.end && end > request.start))
    .sort((a, b) => Number(!a.hours) - Number(!b.hours) || a.order - b.order)
    .map(({ candidate }) => candidate)

  return request.tastes.flatMap((taste) => open.filter((place) => place.taste === taste).slice(0, PER_TASTE))
}
