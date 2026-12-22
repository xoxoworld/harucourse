import { expect, test } from 'vitest'
import { parseCourseRequest } from './course-request'
import { parseAlternatives, parseRemake } from './edit-request'

const now = new Date('2027-01-04T04:00:00Z') // 서울 13:00
const request = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, tastes: ['food'], note: '' }
const places = [{ placeId: '1', stayMinutes: 60 }, { placeId: '2', stayMinutes: 30 }]
const good = { request, start: 720, places, index: 1 }

test('이미 시작한 코스도 고칠 수 있다', () => {
  expect(parseCourseRequest(request, now).ok).toBe(false)
  expect(parseAlternatives(good, now)).toEqual({ ok: true, value: good })
})

test('조건이 틀리면 그 이유를 준다', () => {
  expect(parseAlternatives({ ...good, request: { ...request, tastes: [] } }, now)).toEqual({ ok: false, message: '취향을 하나 이상 골라 주세요' })
})

test.each([
  ['글이 없음', null],
  ['장소 없음', { ...good, places: [] }],
  ['장소가 9곳', { ...good, places: Array.from({ length: 9 }, (_, i) => ({ placeId: String(i), stayMinutes: 60 })) }],
  ['번호가 아님', { ...good, places: [{ placeId: "1' or", stayMinutes: 60 }], index: 0 }],
  ['같은 곳 두 번', { ...good, places: [places[0], places[0]] }],
  ['너무 짧게 머묾', { ...good, places: [{ placeId: '1', stayMinutes: 14 }], index: 0 }],
  ['소수', { ...good, places: [{ placeId: '1', stayMinutes: 60.5 }], index: 0 }],
  ['자리가 범위 밖', { ...good, index: 2 }],
  ['자리가 음수', { ...good, index: -1 }],
  ['요청보다 이른 시작', { ...good, start: 719 }],
  ['끝에 시작', { ...good, start: 1140 }],
])('거절: %s', (_, input) => {
  expect(parseAlternatives(input, now)).toMatchObject({ ok: false, message: expect.any(String) })
})

const remake = { request, keep: [places[0]], avoid: ['2', '3'] }
test('다시 짜기: 고정한 곳이 없어도 된다', () => {
  expect(parseRemake(remake, now)).toEqual({ ok: true, value: remake })
  expect(parseRemake({ ...remake, keep: [] }, now).ok).toBe(true)
})

test.each([
  ['바꿀 곳이 없음', { ...remake, avoid: [] }],
  ['고정과 바꿀 곳이 겹침', { ...remake, avoid: ['1'] }],
  ['번호가 아님', { ...remake, avoid: ['x'] }],
  ['모두 9곳', { ...remake, avoid: Array.from({ length: 8 }, (_, i) => String(i + 2)) }],
  ['고정한 곳의 시간이 틀림', { ...remake, keep: [{ placeId: '1', stayMinutes: 999 }] }],
])('다시 짜기 거절: %s', (_, input) => {
  expect(parseRemake(input, now)).toMatchObject({ ok: false })
})
