import { expect, test } from 'vitest'
import type { CoursePlace } from './course'
import { mustProblem, searchPlaces, type PlaceName } from './must'

const day = { date: '2027-01-09', start: 12 * 60, end: 19 * 60 }
const place = (id: string, hoursText: string | null = '10:00~22:00', restText = '연중무휴'): CoursePlace =>
  ({ id, title: `가게 ${id}`, lat: 37.5446, lng: 127.0557, hoursText, restText })

test('늦게 열거나 점심에 쉬거나 시간을 모르는 곳도 갈 수 있다', () => {
  for (const hours of ['17:00~22:00', '09:00~18:00 (점심시간 12:00~13:00)', null]) expect(mustProblem(day, [place('a', hours)])).toBeNull()
  // 점심에만 여는 곳과 저녁에만 여는 곳은 넣은 순서와 상관없이 함께 된다.
  expect(mustProblem(day, [place('b', '18:00~22:00'), place('a', '11:00~13:00')])).toBeNull()
})

test('그날 못 가는 곳은 이름과 까닭을 준다', () => {
  const closed = '가게 b에 갈 수 없습니다. 그 시각에 영업하지 않습니다. 날짜나 시간을 바꾸거나 빼 주세요.'
  expect(mustProblem(day, [place('a'), place('b', '10:00~22:00', '매주 토요일')])).toBe(closed)
  expect(mustProblem(day, [place('b', '08:00~11:00')])).toBe(closed)
  expect(mustProblem(day, [place('b', '20:00~23:00')])).toContain('가게 b에 갈 수 없습니다.')
})

test('하나씩은 되지만 함께는 안 되는 때를 가린다', () => {
  const same = ['a', 'b', 'c'].map((id) => place(id, '12:00~12:30'))
  expect(mustProblem(day, same.slice(0, 2))).toBeNull()
  expect(mustProblem(day, same)).toBe('꼭 갈 곳을 이 시간 안에 모두 갈 수 없습니다. 시간을 늘리거나 한 곳을 빼 주세요.')
})

test('띄어쓰기와 대소문자를 가리지 않고, 그 말로 시작하는 이름이 먼저다', () => {
  const names = ['카페 어니언', 'K2 성수', '어니언 성수', '더 스팟'].map((title, i): PlaceName => ({ id: String(i), title, taste: 'cafe', address: '' }))
  const search = (text: string) => searchPlaces(names, text)?.map(({ title }) => title)
  expect(search('어니언')).toEqual(['어니언 성수', '카페 어니언'])
  expect(search(' k 2')).toEqual(['K2 성수'])
  expect(search('더스팟')).toEqual(['더 스팟'])
  expect(search('블루보틀')).toEqual([])
  expect(searchPlaces(names, '어 ')).toBeNull()
})
