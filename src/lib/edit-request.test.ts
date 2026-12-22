import { expect, test } from 'vitest'
import { parseCourseRequest } from './course-request'
import { parseAlternatives } from './edit-request'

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
