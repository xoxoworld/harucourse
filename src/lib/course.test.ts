import { expect, test } from 'vitest'
import { buildCourse, type CoursePlace } from './course'

const t = (h: number, m = 0) => h * 60 + m
const place = (id: string, hoursText: string | null = '10:00~22:00', meters = 0): CoursePlace => ({
  id, title: id, lat: 37.5446 + meters / 111_195, lng: 127.0557, hoursText, restText: '연중무휴',
})
const build = (places: CoursePlace[], picks: [string, number][], start = t(12), end = t(19)) =>
  buildCourse({ date: '2027-01-09', start, end, places }, picks.map(([placeId, stayMinutes]) => ({ placeId, stayMinutes })))

test('이동 시간을 더해 이어 붙인다', () => {
  expect(build([place('a'), place('b', '10:00~22:00', 600)], [['a', 60], ['b', 30]])).toEqual({
    stops: [
      { placeId: 'a', start: t(12), end: t(13), hours: 'open', restKnown: true, travel: null },
      { placeId: 'b', start: t(13, 12), end: t(13, 42), hours: 'open', restKnown: true, travel: { mode: 'walk', minutes: 12 } },
    ],
    problems: [],
  })
})

test('문 여는 시각까지 30분은 기다린다', () => {
  expect(build([place('a', '12:30~20:00')], [['a', 60]]).stops[0].start).toBe(t(12, 30))
  expect(build([place('a', '12:31~20:00')], [['a', 60]]).problems).toEqual([{ placeId: 'a', reason: 'closed' }])
})

test('준비시간에 걸치거나 마지막 주문 뒤에 도착하면 갈 수 없다', () => {
  const lunch = place('a', '11:00~21:00 준비시간 15:00~17:00')
  expect(build([lunch], [['a', 60]], t(14, 40)).problems).toEqual([{ placeId: 'a', reason: 'closed' }])
  expect(build([lunch], [['a', 60]], t(16, 40)).stops[0].start).toBe(t(17))
  const dinner = place('b', '16:00~23:00 (마지막 주문 21:30)')
  expect(build([dinner], [['b', 30]], t(21, 40), t(23)).problems).toEqual([{ placeId: 'b', reason: 'closed' }])
  expect(build([dinner], [['b', 30]], t(21, 30), t(23)).stops).toHaveLength(1)
})

test('영업시간을 모르면 표시하고 넣는다', () => {
  expect(build([place('a', null)], [['a', 60]]).stops[0]).toMatchObject({ hours: 'unknown', restKnown: false })
})

test('끝 시각을 넘기면 뺀다', () => {
  expect(build([place('a')], [['a', 60]], t(18)).stops).toHaveLength(1)
  expect(build([place('a')], [['a', 60]], t(18, 1)).problems).toEqual([{ placeId: 'a', reason: 'too-late' }])
  expect(build([place('a', null)], [['a', 60]], t(18, 1)).problems).toEqual([{ placeId: 'a', reason: 'too-late' }])
})

test('후보에 없는 곳, 두 번 고른 곳, 이상한 머무는 시간은 뺀다', () => {
  const result = build([place('a'), place('b'), place('c'), place('d')], [['x', 60], ['a', 60], ['a', 60], ['b', 14], ['c', 181], ['d', 30.5]])
  expect(result.stops.map((stop) => stop.placeId)).toEqual(['a'])
  expect(result.problems).toEqual([
    { placeId: 'x', reason: 'not-candidate' },
    { placeId: 'a', reason: 'duplicate' },
    { placeId: 'b', reason: 'bad-stay' },
    { placeId: 'c', reason: 'bad-stay' },
    { placeId: 'd', reason: 'bad-stay' },
  ])
})

test('뺀 곳을 건너뛰고 앞의 장소에서 바로 이동한다', () => {
  const places = [place('a'), place('b', '20:00~22:00', 1200), place('c', '10:00~22:00', 600)]
  const { stops } = build(places, [['a', 60], ['b', 60], ['c', 60]])
  expect(stops[1]).toMatchObject({ placeId: 'c', start: t(13, 12), travel: { minutes: 12 } })
})
