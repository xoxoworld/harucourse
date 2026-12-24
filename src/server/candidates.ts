import { areaAt, AREAS, type Area } from '../lib/areas'
import { MIN_STAY, type CoursePlace } from '../lib/course'
import type { CourseRequest, Taste } from '../lib/course-request'
import { clock } from '../lib/course-text'
import { hoursOn } from '../lib/hours'
import type { PlaceName } from '../lib/must'
import { straightKm } from '../lib/travel'
import type { Place, Popup } from '../generated/prisma/client'
import { db } from './db'

export type Photo = { url: string; license: string }
export type Candidate = CoursePlace & { taste: Taste; address: string; until?: string; photo?: Photo }

const PER_TASTE = 20
/** 넓은 동네에서 한 취향이 이보다 적을 때만 이웃 동네의 장소로 메운다. */
const ENOUGH = 5
const KM_PER_DEGREE = 111.195

function tasteOf({ typeId, categoryCode }: { typeId: number; categoryCode: string }): Taste {
  if (categoryCode.startsWith('FD05')) return 'cafe'
  if (typeId === 39) return 'food'
  return typeId === 38 ? 'shopping' : 'culture'
}

function toCandidate(place: Place): Candidate {
  // 정보가 바뀐 뒤 상세를 다시 받지 못했으면 옛 영업시간을 믿지 않는다.
  const fresh = place.detailModifiedTime === place.modifiedTime
  return {
    id: place.contentId,
    title: place.title,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    taste: tasteOf(place),
    hoursText: fresh ? place.hoursText : null,
    restText: fresh ? place.restText : null,
    photo: place.imageUrl && place.imageLicense ? { url: place.imageUrl, license: place.imageLicense } : undefined,
  }
}

const fromPopup = ({ id, title, lat, lng, lastDay, opens, closes }: Popup): Candidate => ({
  id, title, address: '지도에서 고른 위치', lat, lng, taste: 'popup',
  hoursText: opens === null || closes === null ? null : `${clock(opens)}~${clock(closes)}`,
  restText: null,
  until: lastDay,
})

/** 그날 하는 내 팝업 */
const popupsOn = async (userId: string, date: string, ids?: string[]) =>
  (await db.popup.findMany({ where: { userId, id: ids && { in: ids }, firstDay: { lte: date }, lastDay: { gte: date } }, orderBy: { id: 'asc' } })).map(fromPopup)

/** 적힌 순서대로 돌려준다. 사라진 곳은 뺀다. mine이 있으면 그날 하는 그 사람의 팝업도 찾는다. */
export async function findPlaces(ids: string[], mine?: { userId: string; date: string }): Promise<Candidate[]> {
  const popupIds = ids.filter((id) => !/^\d+$/.test(id))
  const [places, popups] = await Promise.all([
    db.place.findMany({ where: { contentId: { in: ids }, gone: false } }),
    mine && popupIds.length ? popupsOn(mine.userId, mine.date, popupIds) : [],
  ])
  return [...places.map(toCandidate), ...popups].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
}

/** 동네를 넉넉하게 감싸는 네모 안의 장소 */
function placesAround({ lat, lng, radiusKm }: Area) {
  const north = (radiusKm * 1.01) / KM_PER_DEGREE
  const east = north / Math.cos((lat * Math.PI) / 180)
  const around = { lat: { gte: lat - north, lte: lat + north }, lng: { gte: lng - east, lte: lng + east } }
  return db.place.findMany({ where: { gone: false, ...around }, orderBy: { contentId: 'asc' } })
}

/** 꼭 갈 곳을 찾을 이름 목록. 역에서 가까운 곳부터 준다. */
export async function listPlaces(area: Area): Promise<PlaceName[]> {
  return (await placesAround(area))
    .map((place) => ({ place, km: straightKm(area, place) }))
    .filter(({ km }) => km <= area.radiusKm)
    .sort((a, b) => a.km - b.km)
    .map(({ place }) => ({ id: place.contentId, title: place.title, taste: tasteOf(place), address: place.address }))
}

/** 그날 그 시간에 갈 수 있는 곳을 취향마다 섞어서 고른다. 팝업은 userId의 것만 넣는다. */
export async function findCandidates(
  request: CourseRequest, { userId, random = Math.random }: { userId?: string | null; random?: () => number } = {},
): Promise<Candidate[]> {
  const area = AREAS.find(({ id }) => id === request.areaId)!
  const { radiusKm } = area
  const [places, popups] = await Promise.all([
    placesAround(area),
    userId && request.tastes.includes('popup') ? popupsOn(userId, request.date) : [],
  ])

  const open = [...places.map(toCandidate), ...popups]
    .filter((candidate) => straightKm(area, candidate) <= radiusKm)
    .map((candidate) => ({ candidate, hours: hoursOn(candidate.hoursText, candidate.restText, request.date), order: random() }))
    .filter(({ hours }) => !hours || hours.sessions.some(({ start, end, lastEntry }) =>
      Math.min(end, request.end) - Math.max(start, request.start) >= MIN_STAY && lastEntry >= request.start))
    .sort((a, b) => Number(!a.hours) - Number(!b.hours) || a.order - b.order)
    .map(({ candidate }) => candidate)

  // 반경이 넓으면 유명한 이웃 동네의 장소가 더 많아진다. 건대를 골랐는데 성수 코스가 나왔다.
  const isOwn = (place: Candidate) => radiusKm <= 1 || place.taste === 'popup' || areaAt(place)?.id === area.id
  return request.tastes.flatMap((taste) => {
    const fit = open.filter((place) => place.taste === taste)
    const own = fit.filter(isOwn)
    const others = fit.filter((place) => !isOwn(place)).slice(0, Math.max(0, ENOUGH - own.length))
    return [...own, ...others].slice(0, PER_TASTE)
  })
}
