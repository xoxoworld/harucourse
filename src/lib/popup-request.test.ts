import { expect, test } from 'vitest'
import { parsePopup } from './popup-request'

const now = new Date('2027-01-03T15:30:00Z') // 서울 1월 4일 0시 30분
const good = { title: '팝업', lat: 37.5446, lng: 127.0557, firstDay: '2026-12-20', lastDay: '2027-01-04', opens: 660, closes: 1200, url: 'https://a.kr/b' }
const told = (change: object) => {
  const result = parsePopup({ ...good, ...change }, now)
  return result.ok ? result.value : result.message
}

test('맞는 팝업은 그대로 받고, 이름의 앞뒤 빈칸과 빈 링크를 정리한다', () => {
  expect(told({})).toEqual(good)
  expect(told({ title: `  ${'가'.repeat(40)} `, url: ' ' })).toEqual({ ...good, title: '가'.repeat(40), url: null })
  expect(told({ opens: null, closes: null, url: null })).toMatchObject({ opens: null, closes: null, url: null })
  expect(told({ opens: 0, closes: 1440 })).toMatchObject({ opens: 0, closes: 1440 })
  expect(told({ userId: '남', id: 'x' })).toEqual(good)
})

const LINK = '링크는 http나 https로 시작하는 주소만 쓸 수 있습니다.'
const NAME = '이름을 1~40자로 써 주세요. 주소와 < 기호는 쓸 수 없습니다.'
const BOTH = '여는 시각과 닫는 시각을 모두 골라 주세요.'
const TIME = '닫는 시각을 여는 시각보다 늦게 골라 주세요.'
const DAY = '날짜를 확인해 주세요.'
const PLACE = '고를 수 있는 동네의 역에서 먼 곳입니다. 더 가까운 곳을 골라 주세요.'
test.each([
  [{ title: ' ' }, NAME], [{ title: '가'.repeat(41) }, NAME], [{ title: '<b>' }, NAME], [{ title: 'http://a.kr' }, NAME],
  [{ lastDay: '2027-01-03' }, '이미 끝난 팝업입니다.'],
  [{ firstDay: '2027-01-06', lastDay: '2027-01-05' }, '끝나는 날이 시작하는 날보다 빠릅니다.'],
  [{ firstDay: '2027-02-30' }, DAY], [{ lastDay: '' }, DAY],
  [{ opens: null }, BOTH], [{ closes: null }, BOTH],
  [{ opens: 1200, closes: 1200 }, TIME],
  [{ url: 'javascript:alert(1)' }, LINK], [{ url: 'a.kr' }, LINK], [{ url: `https://a.kr/${'a'.repeat(500)}` }, LINK],
  [{ lat: 37.5446 + 1010 / 111_195 }, PLACE], [{ lat: null }, '지도에서 위치를 골라 주세요.'],
])('%o', (change, message) => expect(told(change)).toBe(message))

test('모양이 다르면 받지 않는다', () => {
  for (const input of [null, 'x', {}, { ...good, opens: 661 }, { ...good, closes: 1470 }, { ...good, lat: NaN }]) expect(parsePopup(input, now).ok).toBe(false)
})
