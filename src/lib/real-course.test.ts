import { expect, test } from 'vitest'
import { reschedule, type EditPlace } from './edit-course'
import { legKey, routeNote, withRoutes } from './real-course'

const place = (placeId: string, meters: number, hoursText = '10:00~22:00'): EditPlace => ({
  placeId, title: placeId, address: '서울', taste: 'food', lat: 37.5446 + meters / 111_195, lng: 127.0557, hoursText, restText: '연중무휴', reason: '', stayMinutes: 60,
})
const day = { date: '2027-01-09', start: 660, end: 1140 }
const course = (...places: EditPlace[]) => {
  const result = reschedule(day, places)
  if (!result.ok) throw new Error(result.title)
  return result.stops
}
const route = (minutes: number, transfers = 0) => ({ minutes, transfers, path: [] })

test('늦지 않으면 시각은 그대로 두고 이동 시간만 바꾼다', () => {
  const stops = course(place('a', 0), place('b', 600), place('c', 1200))
  const shown = withRoutes(stops, day, { [legKey(stops[0], stops[1])]: route(15) })
  expect(shown.moved).toBe(false)
  expect(shown.stops[1]).toEqual({ ...stops[1], travel: { mode: 'walk', minutes: 15, transfers: 0, exact: true } })
  expect(shown.stops[2]).toBe(stops[2])
  expect(routeNote(shown).basis).toContain('“약”이 붙은')
})

test('늦으면 뒤의 시각까지 다시 맞춘다', () => {
  const stops = course(place('a', 0), place('b', 600), place('c', 1200))
  const late = withRoutes(stops, day, { [legKey(stops[0], stops[1])]: route(16) })
  expect(late.moved).toBe(true)
  expect(late.stops.map(({ start }) => start)).toEqual([660, 740, 815])
  expect(late.stops[1].travel).toMatchObject({ minutes: 16, exact: true })
})

test('시각을 미룰 수 없으면 앞 장소에서 일찍 나온다', () => {
  const stops = course(place('a', 0), place('b', 600), place('c', 1200))
  const shown = withRoutes(stops, { ...day, end: 870 }, { [legKey(stops[0], stops[1])]: route(16) })
  expect(shown.stops.map(({ start, end }) => [start, end])).toEqual([[660, 715], [735, 795], [810, 870]])
  expect(shown.stops.some(({ late }) => late)).toBe(false)
  expect(routeNote(shown).change).toContain('시각을 다시 맞췄습니다')
})

test('30분도 머물 수 없게 되면 줄이지 않고 늦는 분을 알린다', () => {
  const stops = course(place('a', 0), place('b', 600), place('c', 1200))
  // 첫 구간은 31분, 다음 구간은 1분 늦는다
  const shown = withRoutes(stops, { ...day, end: 870 }, { [legKey(stops[0], stops[1])]: route(46), [legKey(stops[1], stops[2])]: route(16) })
  expect(shown.stops.map(({ start, end, late }) => [start, end, late])).toEqual([[660, 720, undefined], [735, 790, 31], [810, 870, undefined]])
  expect(routeNote(shown).change).toContain('2번까지 가는 길이 빠듯합니다')
})

test('늦은 구간을 맞출 때 어림보다 가까운 구간은 당기지 않는다', () => {
  // a는 12:00에 끝나고 b는 12:55에 연다. 어림 25분이면 30분을 기다리지만 실제 10분이면 45분을 기다려야 한다.
  const stops = course(place('a', 0), place('b', 1450, '12:55~22:00'), place('c', 2050))
  const shown = withRoutes(stops, day, { [legKey(stops[0], stops[1])]: route(10), [legKey(stops[1], stops[2])]: route(16) })
  expect(shown.moved).toBe(true)
  expect(shown.stops.map(({ start }) => start)).toEqual([660, 775, 855])
  expect(shown.stops[1].travel?.minutes).toBe(10)
})

test('길을 하나도 모르면 받은 코스 그대로다', () => {
  const stops = course(place('a', 0), place('b', 600))
  expect(withRoutes(stops, day, {})).toEqual({ stops, moved: false })
  expect(routeNote({ stops, moved: false }).basis).toBe('이동 시간은 거리로 어림한 값입니다.')
  expect(routeNote({ stops: stops.slice(0, 1), moved: false }).basis).toBe('')
})
