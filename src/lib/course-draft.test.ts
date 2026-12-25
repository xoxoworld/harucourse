import { expect, test } from 'vitest'
import type { CourseResult } from '../server/make-course'
import { keepDraft, takeDraft } from './course-draft'
import type { CourseRequest } from './course-request'

function storage(): () => Storage {
  const values = new Map<string, string>()
  return () => ({ getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) }) as Storage
}
const blocked = (): Storage => { throw new Error('막힘') }
const now = Date.parse('2027-01-04T04:00:00Z')
const request: CourseRequest = { areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, tastes: ['food'], note: '' }
const draft = { request, start: 720, course: { source: 'ai', notice: null, dropped: [], stops: [] } as CourseResult, saved: null }

test('한 번만 꺼낼 수 있다', () => {
  const store = storage()
  expect(keepDraft(store, draft, now)).toBe(true)
  expect(takeDraft(store, now + 60_000)).toEqual(draft)
  expect(takeDraft(store, now + 60_000)).toBeNull()
})

test('열두 시간이 지나면 버린다', () => {
  const store = storage()
  keepDraft(store, draft, now)
  expect(takeDraft(store, now + 12 * 3_600_000 + 1)).toBeNull()
})

test.each(['{', 'null', '{"version":1}', '{"version":2,"keptAt":1799035200000}'])('모양이 다르면 버린다: %s', (text) => {
  const store = storage()
  store().setItem('harucourse:draft', text)
  expect(takeDraft(store, now)).toBeNull()
  expect(store().getItem('harucourse:draft')).toBeNull()
})

test('저장소를 쓸 수 없어도 멈추지 않는다', () => {
  expect(keepDraft(blocked, draft, now)).toBe(false)
  expect(takeDraft(blocked, now)).toBeNull()
})
