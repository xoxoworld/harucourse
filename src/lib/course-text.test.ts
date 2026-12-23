import { expect, test } from 'vitest'
import { cannotVisit, clock, hoursLabel, kakaoPlaceUrl, kakaoRouteUrl, fromStation, untilText } from './course-text'

test('시각', () => {
  expect([0, 725, 1440, 1500].map(clock)).toEqual(['00:00', '12:05', '24:00', '다음날 01:00'])
})

const a = { title: 'KT&G 상상마당, 홍대/본관', lat: 37.55, lng: 126.92 }
const b = { title: '산띠', lat: 37.56, lng: 126.93 }
const nameA = encodeURIComponent('KT&G 상상마당 홍대 본관')
const nameB = encodeURIComponent('산띠')

test('카카오맵 주소에서 이름의 쉼표와 빗금이 자리를 밀지 않는다', () => {
  expect(kakaoPlaceUrl(a)).toBe(`https://map.kakao.com/link/map/${nameA},37.55,126.92`)
  expect(kakaoRouteUrl(a, b, 'walk')).toBe(`https://map.kakao.com/link/by/walk/${nameA},37.55,126.92/${nameB},37.56,126.93`)
  expect(kakaoRouteUrl(a, b, 'transit')).toBe(`https://map.kakao.com/link/by/traffic/${nameA},37.55,126.92/${nameB},37.56,126.93`)
})

test('모르는 것을 확인된 것처럼 말하지 않는다', () => {
  expect(hoursLabel({ hours: 'open', restKnown: true })).toBe('이 시각 영업')
  expect(hoursLabel({ hours: 'open', restKnown: false })).toBe('휴무일 미확인')
  expect(hoursLabel({ hours: 'unknown', restKnown: false })).toBe('영업시간 미확인')
  expect(hoursLabel({ hours: 'unknown', restKnown: true })).toBe('영업시간 미확인')
})

test('갈 수 없는 이유를 말한다', () => {
  expect(cannotVisit('성수연방', 'closed')).toBe('성수연방에 갈 수 없습니다. 그 시각에 영업하지 않습니다.')
  expect(cannotVisit('성수연방', 'too-late')).toBe('성수연방에 갈 수 없습니다. 끝나는 시각을 넘깁니다.')
})

test('팝업이 끝나는 날', () => {
  expect(untilText('2026-12-28')).toBe('12/28까지')
  expect(untilText('2027-01-04')).toBe('1/4까지')
})

test('역에서 얼마나 떨어졌는지', () => {
  const at = (north: number, east: number) =>
    fromStation({ lat: 37.5446 + north / 111_195, lng: 127.0557 + east / (111_195 * Math.cos((37.5446 * Math.PI) / 180)) })
  expect(at(0, 0)).toBe('성수역')
  expect(at(100, 0)).toBe('성수역에서 북쪽으로 약 100m')
  expect([[50, 50], [0, 50], [-50, 50], [-50, 0], [-50, -50], [0, -50], [50, -50]].map(([north, east]) => at(north, east).split(' ')[1]))
    .toEqual(['북동쪽으로', '동쪽으로', '남동쪽으로', '남쪽으로', '남서쪽으로', '서쪽으로', '북서쪽으로'])
  expect(at(1010, 0)).toBe('역에서 1km가 넘습니다.')
  expect(fromStation({ lat: 37.5568, lng: 126.9237 })).toBe('홍대입구역')
})
