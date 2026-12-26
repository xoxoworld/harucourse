import { expect, test } from 'vitest'
import { dedupe, isCoursePlace } from './place-filter'

test.each(['홍익약국', '아이리스피부과의원 성수', 'CU 홍대동교로점', 'GS25 을지로3가점', '세븐일레븐 동교다온점', '오렌즈 종로점', '으뜸50안경 종로점', '윙크렌즈스토어 건대입구역점', '룩옵티컬 강남역점'])(
  '쇼핑에서 뺀다: %s', (title) => expect(isCoursePlace(38, title)).toBe(false))

test.each(['종로귀금속거리', '올리브영N 성수', '아더 성수 스페이스', '카카오프렌즈 타임스퀘어점'])(
  '쇼핑에 남긴다: %s', (title) => expect(isCoursePlace(38, title)).toBe(true))

test('쇼핑이 아니면 거르지 않는다', () => {
  expect(isCoursePlace(39, '옛날약국 카페')).toBe(true)
})

test('100m 안에 이름이 같은 곳은 먼저 나온 하나만 남긴다', () => {
  const at = (title: string, meters = 0) => ({ title, lat: 37.57 + meters / 111_195, lng: 126.99 })
  const first = at('쌈지길')
  expect(dedupe([first, at('쌈지길[면세점(TAX REFUND SHOP)]', 90)])).toEqual([first])
  expect(dedupe([first, at('쌈지길', 110)])).toHaveLength(2)
  expect(dedupe([at('카카오프렌즈 홍대 플래그십 스토어'), at('카카오프렌즈 홍대플래그십 스토어')])).toHaveLength(1)
  expect(dedupe([first, at('인사동')])).toHaveLength(2)
})
