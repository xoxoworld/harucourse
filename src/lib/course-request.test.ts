import { expect, test } from 'vitest'
import { earliestStart } from './course-request'
import { parseCourseRequest } from './parse-course-request'

const now = new Date('2027-01-03T15:30:00Z') // 서울 1월 4일 00:30
const valid = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, tastes: ['food', 'cafe'], note: '' }
const message = (change: object, at = now) => {
  const result = parseCourseRequest({ ...valid, ...change }, at)
  return result.ok ? null : result.message
}

test('맞는 조건은 그대로 받고 요청 글의 앞뒤 공백을 지운다', () => {
  expect(parseCourseRequest({ ...valid, note: '  조용한 곳  ' }, now)).toEqual({ ok: true, value: { ...valid, note: '조용한 곳' } })
})

test('날짜는 서울 기준 오늘부터 90일까지, 실제로 있는 날만', () => {
  expect(message({ date: '2027-01-03' })).toMatch(/날짜/)
  expect(message({ date: '2027-04-04' })).toBeNull()
  expect(message({ date: '2027-04-05' })).toMatch(/날짜/)
  expect(message({ date: '2027-02-30' })).toMatch(/날짜/)
  expect(message({ date: '2027-1-5' })).toMatch(/날짜/)
})

test('시각은 10시부터 24시까지 30분 단위, 길이는 3시간에서 12시간', () => {
  expect(message({ start: 600, end: 780 })).toBeNull()
  expect(message({ start: 720, end: 1440 })).toBeNull()
  for (const change of [{ start: 570 }, { end: 1470 }, { start: 725 }, { start: 990, end: 1140 }, { start: 600, end: 1350 }, { start: 1140, end: 720 }, { start: '720' }]) {
    expect(message(change)).toMatch(/시각/)
  }
})

test('오늘인데 시작 시각이 지났으면 알려 준다', () => {
  const noon = new Date('2027-01-04T03:10:00Z') // 서울 12:10
  expect(message({}, noon)).toBe('이미 지난 시각입니다. 시작 시각을 늦춰 주세요')
  expect(message({ start: 750 }, noon)).toBeNull()
  expect(message({ date: '2027-01-05' }, noon)).toBeNull()
})

test('오늘이면 지금보다 늦은 첫 시각부터 고를 수 있다', () => {
  const at = (time: string, date = '2027-01-04') => earliestStart(date, new Date(`2027-01-04T${time}:00+09:00`))
  expect([at('08:00'), at('12:00'), at('12:01'), at('12:30'), at('23:45')]).toEqual([600, 720, 750, 750, 1440])
  expect(at('12:01', '2027-01-05')).toBe(600)
})

test('동네, 취향, 요청 글', () => {
  expect(message({ areaId: 'busan' })).toMatch(/동네/)
  for (const tastes of [[], ['food', 'food'], ['hotel']]) expect(message({ tastes })).toMatch(/취향/)
  expect(message({ note: '가'.repeat(100) })).toBeNull()
  expect(message({ note: '가'.repeat(101) })).toMatch(/100자/)
  expect(parseCourseRequest(null, now).ok).toBe(false)
})
