import { expect, test } from 'vitest'
import { hoursOn } from './hours'

const t = (h: number, m = 0) => h * 60 + m
const on = (hours: string, date = '2027-01-04', rest = '연중무휴') => hoursOn(hours, rest, date)
const one = (start: number, end: number, lastEntry = end) => ({ sessions: [{ start, end, lastEntry }], restKnown: true })

test.each([
  ['11:00~21:30', one(t(11), t(21, 30))],
  ['10:00 - 05:00', one(t(10), t(29))],
  ['매일 11:00~익일 02:00', one(t(11), t(26))],
  ['16:00~23:00 (마지막 주문 21:30)', one(t(16), t(23), t(21, 30))],
  ['10:00~18:00 (입장 마감 17:00)', one(t(10), t(18), t(17))],
  ['24시간', one(0, t(24))],
  ['상시 개방', one(0, t(24))],
])('%s', (text, expected) => expect(on(text)).toEqual(expected))

test('준비시간이 하루를 둘로 나누고, 마지막 주문은 자기 구간에 붙는다', () => {
  expect(on('- 12:00~22:00- 준비시간 15:30~17:00- 마지막 주문 14:30, 21:00')?.sessions).toEqual([
    { start: t(12), end: t(15, 30), lastEntry: t(14, 30) },
    { start: t(17), end: t(22), lastEntry: t(21) },
  ])
})

test('요일별 시간', () => {
  const text = '- 월요일~목요일 11:30~21:30- 금요일~일요일 10:00~21:30'
  expect(on(text, '2027-01-04')?.sessions[0].start).toBe(t(11, 30))
  expect(on(text, '2027-01-10')?.sessions[0].start).toBe(t(10))
  expect(on('화~목요일 17:00~24:00, 금•토요일 17:00~01:00, 일요일 15:00~23:00', '2027-01-09')?.sessions[0].end).toBe(t(25))
  expect(on('- 일요일~목요일 08:30~06:00- 금요일~토요일 상시 영업', '2027-01-08')?.sessions[0]).toMatchObject({ start: 0, end: t(24) })
})

test('안 적힌 요일은 쉬는 날', () => {
  expect(on('화 ~ 토 12:00 - 18:00', '2027-01-04')?.sessions).toEqual([])
})

test('계절별 시간은 방문한 달로 고른다', () => {
  const text = '- 하절기(3월~10월) 09:00~18:00- 동절기(11월~2월) 09:00~17:00'
  expect(on(text, '2027-01-04')?.sessions[0].end).toBe(t(17))
  expect(on(text, '2027-07-05')?.sessions[0].end).toBe(t(18))
})

test('쉬는 날', () => {
  expect(on('11:00~21:00', '2027-01-10', '매주 일요일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-01-04', '매주 일요일, 월요일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-02-07', '1월 1일 / 설·추석 연휴')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-09-15', '매주 월요일 / 설·추석 당일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-01-05', '매주 월요일 / 설·추석 당일')?.sessions).toHaveLength(1)
})

test('휴무일이 비어 있으면 시간은 쓰되 모른다고 표시한다', () => {
  expect(on('11:00~21:00', '2027-01-04', '')).toMatchObject({ restKnown: false })
})

test.each([
  '점포 별로 상이함', '※ 전시마다 상이하므로 전화문의 요망', '',
  '[커피, 음료, 와인] 09:30~02:00[베이커리] 12:00~02:00',
  '10:00~18:00 ※ 토요일 09:00~16:00 (특별전 기간에만 운영)',
  '[공연시간]- 월요일~금요일 17:00- 토요일 14:00 / 17:00- 일요일 14:00',
  '- 하절기 11:00~18:00- 동절기 11:00~17:00',
  '09:00~18:00※ 공연 여부에 따라 운영시간 상이',
])('미확인: %s', (text) => expect(on(text)).toBeNull())

test('읽지 못한 휴무일도 미확인', () => {
  expect(on('11:00~21:00', '2027-01-04', '점포별로 상이함')).toBeNull()
})

test('시간을 몰라도 휴무일이 확실하면 쉬는 날', () => {
  expect(on('점포 별로 상이함', '2027-01-04', '매주 월요일')?.sessions).toEqual([])
})

test('매월 몇째 요일 휴무', () => {
  expect(on('11:00~21:00', '2027-01-11', '매월 둘째, 넷째 월요일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-01-04', '매월 둘째, 넷째 월요일')?.sessions).toHaveLength(1)
})

test('공휴일 시간이 따로 있으면 그것을 쓴다', () => {
  const text = '평일 09:00~21:00 / 토 09:00~18:30 / 일,공휴일 10:30~18:30'
  expect(on(text, '2027-03-01')?.sessions[0].start).toBe(t(10, 30))
  expect(on(text, '2027-01-04')?.sessions[0].start).toBe(t(9))
})

test('공휴일 목록이 없는 해에는 명절 휴무를 판단하지 않는다', () => {
  expect(on('11:00~21:00', '2028-01-04', '설·추석 당일')).toBeNull()
  expect(on('11:00~21:00', '2028-01-04', '연중무휴')?.sessions).toHaveLength(1)
})
