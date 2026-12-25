import { expect, test } from 'vitest'
import { move, reschedule, toEditPlace, type EditPlace } from './edit-course'

const t = (h: number, m = 0) => h * 60 + m
const place = (placeId: string, meters = 0, hoursText = '10:00~22:00', stayMinutes = 60): EditPlace => ({
  placeId, title: `가게 ${placeId}`, address: '서울', taste: 'food', lat: 37.5446 + meters / 111_195, lng: 127.0557,
  hoursText, restText: '연중무휴', reason: `이유 ${placeId}`, stayMinutes,
})
const day = { date: '2027-01-09', start: t(11), end: t(19) }
const stopsOf = (places: EditPlace[], input = day) => {
  const result = reschedule(input, places)
  if (!result.ok) throw new Error(result.title)
  return result.stops
}

test('순서가 같으면 그대로이고, 바꿨다가 되돌려도 처음과 같다', () => {
  const first = stopsOf([place('a'), place('b', 600, '11:20~22:00', 30), place('c', 900)])
  expect(stopsOf(first.map(toEditPlace))).toEqual(first)
  const swapped = stopsOf(move(first.map(toEditPlace), 1, -1))
  expect(swapped[0].start).toBe(t(11, 20))
  expect(stopsOf(move(swapped.map(toEditPlace), 1, -1))).toEqual(first)
})

test('새 순서로 시각과 이동을 다시 계산하고, 이유와 머무는 시간은 장소를 따라간다', () => {
  expect(stopsOf([place('b', 600, undefined, 30), place('a')])).toMatchObject([
    { placeId: 'b', start: t(11), end: t(11, 30), travel: null, reason: '이유 b' },
    { placeId: 'a', start: t(11, 45), end: t(12, 45), travel: { mode: 'walk', minutes: 13 }, reason: '이유 a' },
  ])
})

test('한 곳이라도 갈 수 없으면 바꾸지 않고 이유를 준다', () => {
  expect(reschedule(day, [place('a'), place('b', 0, '10:00~11:30')])).toEqual({ ok: false, title: '가게 b', reason: 'closed' })
  expect(reschedule({ ...day, end: t(12, 30) }, [place('a'), place('b')])).toEqual({ ok: false, title: '가게 b', reason: 'too-late' })
})

test('move는 원래 목록을 건드리지 않는다', () => {
  const items = ['a', 'b', 'c']
  expect(move(items, 0, 1)).toEqual(['b', 'a', 'c'])
  expect(items).toEqual(['a', 'b', 'c'])
})

test('사진은 장소를 따라가고, 없는 곳에는 생기지 않는다', () => {
  const photo = { url: 'https://tong.visitkorea.or.kr/a.jpg', license: 'Type3' }
  const stops = stopsOf(move([{ ...place('a'), photo }, place('b')], 0, 1))
  expect(stops.map((stop) => stop.photo)).toEqual([undefined, photo])
  expect(stops.map(toEditPlace).map((each) => each.photo)).toEqual([undefined, photo])
})

test('팝업이 끝나는 날은 장소를 따라가고, 다른 곳에는 생기지 않는다', () => {
  const stops = stopsOf([{ ...place('a'), until: '2027-01-10' }, place('b')])
  expect(stops.map(({ until }) => until)).toEqual(['2027-01-10', undefined])
  expect(stops.map(toEditPlace).map(({ until }) => until)).toEqual(['2027-01-10', undefined])
})
