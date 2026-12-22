import test from 'node:test'
import assert from 'node:assert/strict'
import { parseItems, hasHours, judge } from './check-places.mjs'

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
