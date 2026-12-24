/**
 * 예시 코스가 없는 동네의 장소를 로컬 DB에서 골라 보여 주고, 이미 있는 예시를 요일마다 검사한다.
 * 실행: npx tsx --env-file=.env scripts/pick-samples.mts
 */
import { AREAS, type Area } from '../src/lib/areas'
import type { Taste } from '../src/lib/course-request'
import { hoursOn } from '../src/lib/hours'
import { SAMPLE_PLACE_IDS } from '../src/lib/sample-places'
import { straightKm, type Point } from '../src/lib/travel'
import { findCandidates, findPlaces, type Candidate } from '../src/server/candidates'
import { db } from '../src/server/db'
import { makeCourse } from '../src/server/make-course'

const WEEK = Array.from({ length: 7 }, (_, i) => `2027-01-${String(4 + i).padStart(2, '0')}`)
const ORDER: Taste[] = ['food', 'culture', 'cafe', 'shopping', 'culture', 'shopping', 'cafe', 'food']
const TASTES: Taste[] = ['food', 'cafe', 'culture', 'shopping']
const DAY = { start: 12 * 60, end: 19 * 60 }

async function pick(area: Area) {
  const request = { areaId: area.id, date: WEEK[0], start: 0, end: 24 * 60, tastes: TASTES, note: '' }
  // 섞지 않고 여러 번 뽑아 20곳 제한 밖의 곳도 본다.
  const pool = new Map((await Promise.all(Array.from({ length: 20 }, () => findCandidates(request)))).flat().map((place) => [place.id, place]))
  const daysOpen = ({ hoursText, restText }: Candidate) => WEEK.filter((date) => {
    const hours = hoursOn(hoursText, restText, date)
    return hours?.restKnown && hours.sessions.some(({ start, end, lastEntry }) => start <= DAY.start && Math.min(end, lastEntry) >= DAY.end - 60)
  }).length
  const steady = [...pool.values()].map((place) => ({ place, days: daysOpen(place) })).filter(({ days }) => days >= 5)
  const picked: Candidate[] = []
  let from: Point = area
  for (const taste of ORDER) {
    // 매일 여는 곳을 먼저, 그다음 앞 장소와 역에서 가까운 곳을 고른다.
    const far = (place: Candidate) => straightKm(from, place) + straightKm(area, place)
    const next = steady.filter(({ place }) => place.taste === taste && !picked.includes(place))
      .sort((a, b) => b.days - a.days || far(a.place) - far(b.place))[0]?.place
    if (!next) {
      console.log(`  ${area.name}: ${taste} 부족`)
      continue
    }
    picked.push(next)
    from = next
  }
  console.log(`  // ${picked.map(({ title }) => title).join(', ')}\n  ${area.id}: [${picked.map(({ id }) => `'${id}'`).join(', ')}],`)
}

async function check(area: Area) {
  const failed: string[] = []
  const inside = (await findPlaces(SAMPLE_PLACE_IDS[area.id])).filter((place) => straightKm(area, place) <= area.radiusKm)
  const lost = SAMPLE_PLACE_IDS[area.id].filter((id) => !inside.some((place) => place.id === id))
  if (lost.length) console.log(`${area.name}: 없어졌거나 반경 밖인 예시 ${lost.join(', ')}`)
  for (const date of WEEK) {
    for (const tastes of [...TASTES.map((taste) => [taste]), TASTES]) {
      const { stops } = await makeCourse({ areaId: area.id, date, ...DAY, tastes, note: '' }, { ask: null, ip: '', now: new Date(), salt: '', dailyLimit: 0 })
      if (stops.length < 2) failed.push(`${date} ${tastes.join('+')}`)
    }
  }
  console.log(`${area.name}: ${failed.length ? `두 곳이 안 되는 조건 ${failed.join(', ')}` : '통과'}`)
}

for (const area of AREAS) await (area.id in SAMPLE_PLACE_IDS ? check(area) : pick(area))
await db.$disconnect()
