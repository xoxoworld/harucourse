import { expect, test } from 'vitest'
import { travelBetween } from './travel'

const seongsu = { lat: 37.5446, lng: 127.0557 }
const north = (meters: number) => ({ ...seongsu, lat: seongsu.lat + meters / 111_195 })

test('가까우면 걷고, 걸어서 30분이 넘으면 대중교통으로 어림한다', () => {
  expect(travelBetween(seongsu, seongsu)).toEqual({ mode: 'walk', minutes: 0 })
  expect(travelBetween(seongsu, north(600))).toEqual({ mode: 'walk', minutes: 12 })
  expect(travelBetween(seongsu, north(1540))).toEqual({ mode: 'walk', minutes: 30 })
  expect(travelBetween(seongsu, north(1560)).mode).toBe('transit')
  expect(travelBetween(seongsu, north(4990))).toEqual({ mode: 'transit', minutes: 30 })
})
