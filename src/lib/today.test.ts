import { expect, test } from 'vitest'
import type { ShownStop } from './real-course'
import { minutesInto, stepAt } from './today'

const stop = (title: string, start: number, end: number, minutes?: number) =>
  ({ title, start, end, lat: 37.5, lng: 127, travel: minutes === undefined ? null : { mode: 'walk', minutes, exact: true } }) as ShownStop
const stops = [stop('국수집', 720, 780), stop('서울숲', 810, 870, 12), stop('카페', 870, 930, 0)]

test('시작 전, 머무는 중, 이동 중, 마지막 장소, 끝난 뒤를 가린다', () => {
  expect(stepAt(stops, 0)).toEqual({ label: '첫 장소', title: '국수집', text: '12:00에 시작합니다.', href: expect.stringContaining('/link/to/'), to: '국수집' })
  expect(stepAt(stops, 720)).toMatchObject({ label: '지금 있을 곳', title: '국수집', text: '13:18에 출발, 서울숲까지 걸어서 12분', href: expect.stringContaining('/link/by/walk/') })
  expect(stepAt(stops, 797)).toMatchObject({ label: '출발 전까지 여유', title: '국수집' })
  expect(stepAt(stops, 798)).toMatchObject({ label: '이동할 시간', title: '서울숲', text: '13:30까지 도착, 걸어서 12분' })
  expect(stepAt(stops, 810)).toMatchObject({ label: '지금 있을 곳', title: '서울숲', text: '14:30부터 카페' })
  expect(stepAt(stops, 870)).toEqual({ label: '지금 있을 곳', title: '카페', text: '15:30에 코스가 끝납니다.' })
  expect(stepAt(stops, 930)).toEqual({ label: '지금', text: '오늘 코스가 끝났습니다.' })
})

test('다른 날과 빈 코스에는 없고, 길이 빠듯하면 일찍 나서게 한다', () => {
  expect(stepAt(stops, -1)).toBeNull()
  expect(stepAt(stops, 1440)).toBeNull()
  expect(stepAt([], 720)).toBeNull()
  expect(stepAt([stops[0], stop('먼 곳', 790, 850, 20)], 730)).toMatchObject({ text: '12:50에 출발, 먼 곳까지 걸어서 20분' })
  const guessed = { ...stops[1], travel: { mode: 'walk', minutes: 12 } } as ShownStop
  expect(stepAt([stops[0], guessed], 730)).toMatchObject({ text: '13:15에 출발, 서울숲까지 걸어서 약 12분' })
})

test('서울 날짜로 센다', () => {
  expect(minutesInto('2027-01-04', Date.parse('2027-01-04T03:18:59Z'))).toBe(12 * 60 + 18)
  expect(minutesInto('2027-01-04', Date.parse('2027-01-03T14:59:59Z'))).toBe(-1)
})
