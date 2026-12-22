// 저장한 장소의 영업시간을 얼마나 읽는지 잰다.
import { hoursOn } from '../src/lib/hours'
import { db } from '../src/server/db'

const NAMES: Record<number, string> = { 39: '음식점', 38: '쇼핑', 14: '문화시설', 12: '관광지' }
const WEEK = Array.from({ length: 7 }, (_, i) => `2027-01-${String(4 + i).padStart(2, '0')}`)

const places = await db.place.findMany({ where: { gone: false, detailModifiedTime: { not: null } } })
for (const [typeId, name] of Object.entries(NAMES)) {
  const group = places.filter((place) => place.typeId === Number(typeId))
  const days = group.flatMap((place) => WEEK.map((date) => hoursOn(place.hoursText, place.restText, date)))
  const read = days.filter(Boolean).length
  console.log(`${name}: ${group.length}곳, 읽음 ${((read / days.length) * 100).toFixed(1)}%`)
}
console.log('\n읽지 못한 글')
for (const { title, hoursText, restText } of places) {
  if (WEEK.some((date) => !hoursOn(hoursText, restText, date))) {
    console.log(`${title} | ${hoursText?.replace(/\n/g, ' ⏎ ')} | 휴무: ${restText?.replace(/\n/g, ' ⏎ ')}`)
  }
}
await db.$disconnect()
