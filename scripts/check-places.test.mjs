import test from 'node:test'
import assert from 'node:assert/strict'
import { parseItems, hasHours, judge, mask, report } from './check-places.mjs'

const body = (items, totalCount, resultCode = '0000') =>
  JSON.stringify({ response: { header: { resultCode, resultMsg: 'MSG' }, body: { items, totalCount } } })

test('parseItems: 0건, 1건, 여러 건', () => {
  assert.deepEqual(parseItems(body('', 0)), { total: 0, items: [] })
  assert.deepEqual(parseItems(body({ item: { title: 'a' } }, 1)), { total: 1, items: [{ title: 'a' }] })
  assert.equal(parseItems(body({ item: [{}, {}] }, 2)).items.length, 2)
})

test('parseItems: 오류 응답은 0건으로 세지 않는다', () => {
  assert.throws(() => parseItems(body('', 0, '22')), /22/)
  assert.throws(() => parseItems('<OpenAPI_ServiceResponse>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</OpenAPI_ServiceResponse>'), /SERVICE_KEY_IS_NOT_REGISTERED_ERROR/)
  assert.throws(() => parseItems('{}'))
})

test('hasHours: 분류별 필드, 빈 태그는 없음', () => {
  assert.equal(hasHours(12, { usetime: '09:00~18:00' }), true)
  assert.equal(hasHours(14, { usetimeculture: '10:00~19:00' }), true)
  assert.equal(hasHours(38, { opentime: '11:00~20:00' }), true)
  assert.equal(hasHours(39, { opentimefood: '11:30~21:00' }), true)
  assert.equal(hasHours(39, { opentimefood: ' <br> ' }), false)
  assert.equal(hasHours(39, {}), false)
})

test('judge: 경계값', () => {
  const ok = { food: 10, others: 10, checked: 20, withHours: 10 }
  assert.equal(judge(ok), true)
  assert.equal(judge({ ...ok, food: 9 }), false)
  assert.equal(judge({ ...ok, others: 9 }), false)
  assert.equal(judge({ ...ok, withHours: 9 }), false)
  assert.equal(judge({ food: 0, others: 0, checked: 0, withHours: 0 }), false)
})

test('parseItems: 개수가 없거나 항목이 빠진 응답은 멈춘다', () => {
  assert.throws(() => parseItems(body('', undefined)), /개수/)
  assert.throws(() => parseItems(body('', 50)), /개수/)
})

test('mask: 긴 메시지에서도 키가 일부라도 남지 않는다', () => {
  const key = 'ab+c/d=='
  for (let pad = 0; pad <= 310; pad++) {
    const message = mask(`${'x'.repeat(pad)}${key} ${encodeURIComponent(key)}`, key)
    assert.ok(!message.includes('ab'), `앞 글자 ${pad}개`)
    assert.ok(message.length <= 300)
  }
})

const group = (id, name, total, withHours) => ({
  type: { id, name },
  total,
  places: Array.from({ length: Math.min(total, 30) }, (_, i) => ({ title: `${name}${i}`, hours: i < withHours ? '10:00' : '' })),
  unchecked: Array.from({ length: Math.max(total - 30, 0) }, (_, i) => `${name}나머지${i}`),
  fields: ['contentid', 'opentimeshopping'],
})
const area = (shoppingHours) => ({
  name: '성수',
  groups: [group(39, '음식점', 32, 27), group(38, '쇼핑', 30, shoppingHours)],
  counts: { food: 32, others: 30, checked: 60, withHours: 27 + shoppingHours },
  passed: true,
})

test('report: 판정 근거와 확인하지 않은 이름을 보여 준다', () => {
  const text = report([area(3), area(3)])
  assert.match(text, /숫자 기준 A/)
  assert.match(text, /\| 성수 \| 32 \| 30 \| 30 \/ 60 \(50%\) \| 통과 \|/)
  assert.match(text, /- 음식점나머지1: 영업시간 확인 안 함/)
  assert.doesNotMatch(text, /판정 보류/)
})

test('report: 영업시간이 0%인 분류가 있으면 판정을 보류하고 필드 이름을 보여 준다', () => {
  const text = report([area(0), area(3)])
  assert.match(text, /판정 보류/)
  assert.match(text, /성수 쇼핑: contentid, opentimeshopping/)
  assert.doesNotMatch(text, /숫자 기준 A/)
})
