import { hoursOn } from './hours'
import { travelBetween, type Point, type Travel } from './travel'

export type CoursePlace = Point & { id: string; title: string; hoursText: string | null; restText: string | null }
export type Pick = { placeId: string; stayMinutes: number }
export type Stop = {
  placeId: string
  start: number
  end: number
  hours: 'open' | 'unknown'
  restKnown: boolean
  /** 앞 장소에서 오는 길. 첫 장소는 null. */
  travel: Travel | null
}
export type Problem = {
  placeId: string
  reason: 'not-candidate' | 'duplicate' | 'bad-stay' | 'closed' | 'too-late'
}

const MAX_WAIT = 30
export const MIN_STAY = 15
export const MAX_STAY = 180

/** 고른 순서대로 시각을 매긴다. 갈 수 없는 곳은 빼고 이유를 남긴다. */
export function buildCourse(
  { maxWait = MAX_WAIT, ...input }: { date: string; start: number; end: number; places: CoursePlace[]; maxWait?: number },
  picks: Pick[],
): { stops: Stop[]; problems: Problem[] } {
  const places = new Map(input.places.map((place) => [place.id, place]))
  const seen = new Set<string>()
  const stops: Stop[] = []
  const problems: Problem[] = []
  let previous: CoursePlace | null = null
  let leftAt = input.start

  for (const { placeId, stayMinutes: stay } of picks) {
    const reject = (reason: Problem['reason']) => problems.push({ placeId, reason })
    const place = places.get(placeId)
    if (!place) { reject('not-candidate'); continue }
    if (seen.has(placeId)) { reject('duplicate'); continue }
    seen.add(placeId)
    if (!Number.isInteger(stay) || stay < MIN_STAY || stay > MAX_STAY) { reject('bad-stay'); continue }

    const travel: Travel | null = previous && travelBetween(previous, place)
    const arrival: number = leftAt + (travel?.minutes ?? 0)
    const hours = hoursOn(place.hoursText, place.restText, input.date)
    const start: number | undefined = hours
      ? hours.sessions
          .map((session) => ({ ...session, at: Math.max(arrival, session.start) }))
          .find(({ at, end, lastEntry }) => at - arrival <= maxWait && at <= lastEntry && at + stay <= end)?.at
      : arrival
    if (start === undefined) { reject('closed'); continue }
    if (start + stay > input.end) { reject('too-late'); continue }

    stops.push({ placeId, start, end: start + stay, hours: hours ? 'open' : 'unknown', restKnown: hours?.restKnown ?? false, travel })
    previous = place
    leftAt = start + stay
  }
  return { stops, problems }
}
