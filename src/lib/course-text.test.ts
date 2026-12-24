import { expect, test } from 'vitest'
import { cannotVisit, clock, hoursLabel, kakaoPlaceUrl, kakaoRouteUrl, fromStation, openText, reasonText, stayText, untilText } from './course-text'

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
  expect(hoursLabel({ hours: 'open', restKnown: false })).toBe('쉬는 날을 확인하세요')
  expect(hoursLabel({ hours: 'unknown', restKnown: false })).toBe('영업시간을 확인하세요')
  expect(hoursLabel({ hours: 'unknown', restKnown: true })).toBe('영업시간을 확인하세요')
  const [open, unsure] = [{ hours: 'open', restKnown: true }, { hours: 'open', restKnown: false }] as const
  expect(openText([open, open])).toBe('2곳 모두 가는 시각에 문을 엽니다.')
  expect(openText([open, unsure, { hours: 'unknown', restKnown: true }])).toBe('3곳 중 1곳은 가는 시각에 문을 여는 것을 확인했습니다.')
  expect(openText([unsure])).toBe('')
})

test('머무는 시간', () => {
  expect([50, 60, 90].map(stayText)).toEqual(['50분', '1시간', '1시간 30분'])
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
  expect(at(1010, 0)).toBe('고를 수 있는 동네의 역에서 먼 곳입니다.')
  expect(fromStation({ lat: 37.5568, lng: 126.9237 })).toBe('홍대입구역')
})

const at = (reason: string, start: number, end: number) => ({ reason, start, end })
const middle = { first: false, last: false }

test.each([
  ['점심 무렵의 저녁 식사', at('탐광에서 저녁 식사를 합니다.', 787, 847), middle],
  ['늦은 오후의 점심', at('점심 시간에 방문하기 좋은 맛집입니다.', 900, 960), middle],
  ['오전에 끝나는 점심', at('점심 식사를 합니다.', 600, 660), middle],
  ['중간에 있는 마지막', at('마지막으로 카페에 들릅니다.', 854, 914), middle],
  ['중간에 있는 마무리', at('일정을 여유롭게 마무리하기 좋다.', 854, 914), middle],
  ['뒤로 옮긴 첫 장소', at('10시부터 문을 열어 첫 장소로 방문하기 좋습니다.', 720, 780), middle],
  ['뒤로 옮긴 시작', at('전시를 관람하며 하루를 시작하기 좋습니다.', 720, 780), middle],
])('시각이나 순서와 어긋난 이유는 보이지 않는다: %s', (_, stop, place) => {
  expect(reasonText(stop, place)).toBe('')
})

test.each([
  ['저녁에 걸친 식사', at('저녁 식사를 합니다.', 961, 1021), middle],
  ['저녁 식사 전', at('저녁 식사 전에 가볍게 들르기 좋습니다.', 900, 960), middle],
  ['세 시 전에 앉는 점심', at('점심 식사를 합니다.', 899, 960), middle],
  ['점심 식사 후', at('점심 식사 후 여유롭게 머물기 좋은 카페입니다.', 913, 973), middle],
  ['마지막 장소의 마무리', at('하루를 마무리하기 좋습니다.', 1200, 1260), { first: false, last: true }],
  ['첫 장소의 시작', at('일정을 시작하기 좋습니다.', 600, 660), { first: true, last: false }],
  ['영업 시작 시각', at('오전 10시부터 영업을 시작하는 카페입니다.', 780, 840), middle],
])('맞는 이유는 그대로 보인다: %s', (_, stop, place) => {
  expect(reasonText(stop, place)).toBe(stop.reason)
})
