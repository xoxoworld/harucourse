import type { CourseResult } from '../server/make-course'
import type { CourseRequest } from './course-request'

/** start: 시각을 다시 계산할 때의 기준. 고친 코스의 첫 시각과 다를 수 있다. saved: 이미 저장한 코스면 그 번호와, 그 뒤에 고쳤는지. */
export type Draft = { request: CourseRequest; start: number; course: CourseResult; saved: { id: string; changed: boolean } | null }

/** 지금 화면에 펼친 코스. 어느 버튼으로 로그인하든 이것을 맡겨 두고 간다. */
export const openCourse: { current: Draft | null } = { current: null }

const KEY = 'harucourse:draft'
/** Draft의 모양을 바꾸면 올린다. */
const VERSION = 2
/** 그날 코스를 다니는 동안 */
const KEPT_MS = 12 * 3_600_000

/** 구글이나 카카오맵에 다녀오는 동안 이 탭에만 둔다. 브라우저가 막았으면 false. */
export function keepDraft(storage: () => Storage, draft: Draft, now: number): boolean {
  try {
    storage().setItem(KEY, JSON.stringify({ version: VERSION, keptAt: now, draft }))
    return true
  } catch {
    return false
  }
}

export function takeDraft(storage: () => Storage, now: number): Draft | null {
  try {
    const text = storage().getItem(KEY)
    storage().removeItem(KEY)
    const kept = JSON.parse(text ?? 'null')
    return kept?.version === VERSION && now - kept.keptAt <= KEPT_MS && Array.isArray(kept.draft?.course?.stops) ? kept.draft : null
  } catch {
    return null
  }
}
