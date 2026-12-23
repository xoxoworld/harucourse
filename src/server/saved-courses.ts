import { randomUUID } from 'node:crypto'
import { cannotVisit } from '../lib/course-text'
import type { CourseRequest } from '../lib/course-request'
import { reschedule } from '../lib/edit-course'
import type { KeptPlace } from '../lib/edit-request'
import type { SavedCourse } from '../generated/prisma/client'
import { findPlaces } from './candidates'
import { db } from './db'
import type { PlannedStop } from './plan-course'

const MAX_SAVED = 50
export const NOT_FOUND = '저장한 코스를 찾지 못했습니다.'

export type SavedView = Pick<SavedCourse, 'id' | 'date' | 'start' | 'end' | 'shareId' | 'updatedAt'> & { areaId: CourseRequest['areaId']; stops: PlannedStop[] }

const toView = ({ id, areaId, date, start, end, stops, shareId, updatedAt }: SavedCourse): SavedView =>
  ({ id, areaId: areaId as SavedView['areaId'], date, start, end, stops: stops as unknown as PlannedStop[], shareId, updatedAt })

/** 장소 번호와 머무는 시간만 받아 나머지는 DB에서 채운다. id가 있으면 그 코스를 바꾼다. */
export async function saveCourse(
  userId: string,
  { id, request: { areaId, date, end }, start, places }: { id?: string; request: CourseRequest; start: number; places: KeptPlace[] },
): Promise<{ ok: true; id: string } | { ok: false; status: 404 | 409; message: string }> {
  const known = await findPlaces(places.map(({ placeId }) => placeId), { userId, date })
  if (known.length < places.length) {
    const gone = places.flatMap(({ placeId }, i) => (known.some((place) => place.id === placeId) ? [] : [`${i + 1}번`]))
    return { ok: false, status: 409, message: `${gone.join(', ')} 장소의 정보가 없어져 저장하지 못했습니다. 그 자리를 바꿔 주세요.` }
  }
  const result = reschedule({ date, start, end }, known.map(({ id: placeId, ...place }, i) => ({ ...place, placeId, stayMinutes: places[i].stayMinutes, reason: '' })))
  if (!result.ok) return { ok: false, status: 409, message: cannotVisit(result.title, result.reason) }

  const data = { areaId, date, start, end, stops: result.stops }
  if (id) {
    const { count } = await db.savedCourse.updateMany({ where: { id, userId }, data })
    return count ? { ok: true, id } : { ok: false, status: 404, message: NOT_FOUND }
  }
  // shortcut: 동시에 저장하면 한두 개 넘을 수 있다, 개수가 비용이 되면 잠금을 건다
  if ((await db.savedCourse.count({ where: { userId } })) >= MAX_SAVED) {
    return { ok: false, status: 409, message: `코스는 ${MAX_SAVED}개까지 저장할 수 있습니다. 내 코스에서 지우고 다시 저장해 주세요.` }
  }
  return { ok: true, id: (await db.savedCourse.create({ data: { ...data, userId }, select: { id: true } })).id }
}

export const listCourses = async (userId: string) =>
  (await db.savedCourse.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } })).map(toView)

export async function getCourse(userId: string, id: string) {
  const course = await db.savedCourse.findFirst({ where: { id, userId } })
  return course && toView(course)
}

export const deleteCourse = async (userId: string, id: string) => (await db.savedCourse.deleteMany({ where: { id, userId } })).count > 0

/** 켜져 있으면 주소를 그대로 두고, 껐다 켜면 새로 만든다. updatedAt은 화면에 저장한 날로 나오므로 건드리지 않는다. */
export async function setShared(userId: string, id: string, on: boolean): Promise<{ shareId: string | null } | null> {
  const [row] = await db.$queryRaw<{ shareId: string | null }[]>`
    UPDATE saved_courses SET share_id = CASE WHEN ${on} THEN COALESCE(share_id, ${randomUUID()}) END
    WHERE id = ${id} AND user_id = ${userId} RETURNING share_id AS "shareId"`
  return row ?? null
}

export async function getShared(shareId: string): Promise<Omit<SavedView, 'id' | 'shareId'> | null> {
  const course = await db.savedCourse.findUnique({ where: { shareId } })
  if (!course) return null
  const { areaId, date, start, end, stops, updatedAt } = toView(course)
  return { areaId, date, start, end, stops, updatedAt }
}
