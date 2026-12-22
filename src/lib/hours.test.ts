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

const isClosed = (rest: string, date: string) => on('09:00~18:00', date, rest)?.sessions.length === 0

test.each([
  '매주 월요일 (단, 월요일이 공휴일인 경우 개방하며, 그 다음 첫 번째 평일에 휴관)',
  '매주 월요일※ 단, 정기휴일이 공휴일 및 대체공휴일과 겹칠 경우에는 개방하며, 그 다음의 첫 번째 비공휴일이 정기휴일임',
  '매주 월요일 (단, 공휴일이 월요일인 경우 그 다음날 휴무)',
])('쉬는 요일이 공휴일이면 열고 다음 평일에 쉰다: %s', (rest) => {
  expect(isClosed(rest, '2027-03-01')).toBe(false)
  expect(isClosed(rest, '2027-03-02')).toBe(true)
  expect(isClosed(rest, '2027-03-08')).toBe(true)
  expect(isClosed(rest, '2027-03-09')).toBe(false)
  expect(on('09:00~18:00', '2028-03-06', rest)).toBeNull()
})

test('연휴가 이어지면 연휴가 끝난 평일에 쉰다', () => {
  const rest = '매주 월요일 (단, 월요일이 공휴일인 경우 개방하며, 그 다음 첫 번째 평일에 휴관)'
  expect(isClosed(rest, '2027-02-08')).toBe(false)
  expect(isClosed(rest, '2027-02-09')).toBe(false)
  expect(isClosed(rest, '2027-02-10')).toBe(true)
})

test.each(['매주 월요일 (단, 월요일이 공휴일인 경우 정상 개장)', '매주 월요일 (단, 월요일이 공휴일인 경우 정상영업)'])(
  '공휴일에만 열고 대신 쉬는 날은 없다: %s', (rest) => {
    expect(isClosed(rest, '2027-03-01')).toBe(false)
    expect(isClosed(rest, '2027-03-02')).toBe(false)
    expect(isClosed(rest, '2027-03-08')).toBe(true)
  })

test('이름이 있는 휴일과 날짜', () => {
  const rest = '매주 주말 / 개교기념일(10월 15일) / 부처님오신날 / 크리스마스 / 법정공휴일 / 임시공휴일'
  for (const date of ['2027-01-09', '2027-10-15', '2027-05-13', '2027-12-25', '2027-03-01']) expect(isClosed(rest, date)).toBe(true)
  expect(isClosed(rest, '2027-01-04')).toBe(false)
  expect(isClosed('매달 1, 3번째 월요일 정기 휴무', '2027-01-04')).toBe(true)
  expect(isClosed('매달 1, 3번째 월요일 정기 휴무', '2027-01-11')).toBe(false)
})

test('휴무일에 문의 안내만 있으면 모르는 것으로 표시한다', () => {
  expect(on('10:00~19:00※ 자세한 사항은 전화문의 요망', '2027-01-04', '※ 자세한 사항은 전화문의 요망')).toMatchObject({ restKnown: false })
})

test('실제 자료에서 더 나온 시간 형식', () => {
  expect(on('평일 11:30~22:00주말 및 공휴일 13:00~22:00', '2027-03-01')?.sessions[0].start).toBe(t(13))
  expect(on('09:00~18:00 (점심시간 12:00~13:00)')?.sessions).toHaveLength(2)
  expect(on('13:00-02:00(익일)')).toEqual(one(t(13), t(26)))
  expect(on('11:00-23:00(B.T 15:00-17:00, L.O 21:30)')?.sessions[1]).toEqual({ start: t(17), end: t(23), lastEntry: t(21, 30) })
  const palace = '[2월~5월/9월~10월]- 09:00~18:00- 입장 마감 17:00[6월~8월]- 09:00~18:30- 입장 마감 17:30[11월~1월]- 09:00~17:30- 입장 마감 16:30'
  expect(on(palace, '2027-03-02')).toEqual(one(t(9), t(18), t(17)))
  expect(on(palace, '2027-10-05')).toEqual(one(t(9), t(18), t(17)))
  expect(on(palace, '2027-07-06')).toEqual(one(t(9), t(18, 30), t(17, 30)))
})

test.each([
  ['11:00~22:30평일 브레이크 타임 15:30~16:30※ 주말에는 브레이크 타임 없이 영업', '연중무휴'],
  ['[1층 카페]10:00~20:00[2층·3층]11:00~20:00', '연중무휴'],
  ['11:00-21:00', '정기휴무일'],
  ['16:00~20:00', '월2회'],
  ['11:00~22:00', '연중무휴※ 일부 매장 명절 연휴 휴점'],
])('여전히 미확인: %s / %s', (hours, rest) => expect(on(hours, '2027-01-04', rest)).toBeNull())

test('저녁 마지막 주문이 준비시간보다 이르면 원문이 틀린 것이라 미확인', () => {
  expect(on('09:00~21:00- 점심 마지막 주문 15:00- 준비시간 15:30~16:30- 저녁 마지막 주문 15:00')).toBeNull()
})
