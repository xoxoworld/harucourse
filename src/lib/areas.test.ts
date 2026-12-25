import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { areaAt, AREAS, REGIONS } from './areas'
import { straightKm } from './travel'

const area = (id: string) => AREAS.find((each) => each.id === id)!
const north = (id: string, meters: number) => ({ lat: area(id).lat + meters / 111_195, lng: area(id).lng })

test('겹치는 동네에서는 가까운 역의 동네로 본다', () => {
  const between = (part: number) => ({
    lat: area('jongno').lat + (area('anguk').lat - area('jongno').lat) * part,
    lng: area('jongno').lng + (area('anguk').lng - area('jongno').lng) * part,
  })
  expect(straightKm(between(0.4), area('anguk'))).toBeLessThan(1)
  expect(areaAt(between(0.4))?.id).toBe('jongno')
  expect(areaAt(between(0.6))?.id).toBe('anguk')
})

test('동네마다 다른 반경을 쓴다', () => {
  expect(areaAt(north('bulgwang', 2900))?.id).toBe('bulgwang')
  expect(areaAt(north('bulgwang', 3100))).toBeUndefined()
  expect(areaAt(north('hongdae', 990))?.id).toBe('hongdae')
  expect(areaAt(north('hongdae', 1010))).toBeUndefined()
})

test('동네 이름과 id가 겹치지 않고, 모든 동네가 열린 권역에 있다', () => {
  for (const key of ['id', 'name', 'station'] as const) expect(new Set(AREAS.map((each) => each[key])).size).toBe(AREAS.length)
  expect(new Set(AREAS.map(({ region }) => region))).toEqual(new Set(REGIONS))
})

test('동네마다 공유 미리보기 그림이 있다. 없으면 scripts/draw-previews.mts를 돌린다', () => {
  expect(AREAS.filter(({ id }) => !existsSync(`public/og/${id}.png`)).map(({ id }) => id)).toEqual([])
})
