# 5단계: 긴 하루 채우기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 두 시간 넘게 일찍 끝나는 코스를 코드가 가까운 곳으로 채운다.

**Architecture:** `planCourse`가 답을 고르고 검사를 마친 뒤 `fillDay`를 부른다. `fillDay`는 답의 끝에 후보 번호를 하나씩 붙여 `arrange`로 다시 계산하므로 시각과 영업 검사는 기존 코드를 그대로 쓴다.

**Tech Stack:** 그대로. 새 패키지 없음.

**Spec:** `docs/superpowers/specs/2026-12-23-fill-long-days-design.md`

## Global Constraints

- 비용 0원. Gemini 요청은 측정 전체에서 250번을 넘기지 않는다.
- 최대 8곳, 한 곳 60분, 남는 시간 120분 초과일 때만, 저녁은 17:00~19:30.
- 이유 글: `남는 시간에 들르기 좋은 가까운 곳`
- DB 변경 없음. 커밋에 Claude 표시를 넣지 않는다. push와 PR은 사용자 승인을 받은 뒤에 한다.
- 나쁜 숫자를 빼거나 조건을 바꿔 다시 재지 않는다.

## Review Focus

- 채울 곳이 하나도 없음 → 멈추지 않고 돌거나 오류를 내지 않고 일찍 끝낸다. (Task 1)
- AI가 골랐다가 닫혀 있어 뺀 곳 → 다시 넣지 않는다. 뺐다는 안내와 어긋난다. (Task 1)
- 영업시간을 모르는 곳만 남음 → 더하지 않는다. (Task 1)
- 고정한 곳이 있음 → 머무는 시간과 순서가 그대로다. (Task 1)
- 맛집만 고른 사람 → 식사를 연달아 더하지 않는다. (Task 1)

---

### Task 1: 채우기

**Files:** Modify `src/server/plan-course.ts`, `src/server/plan-course.test.ts`.

**Interfaces — Produces:** `export const FILL_REASON: string`. `arrange`와 `planCourse`의 인자와 반환 형태는 그대로다.

- [ ] **Step 1: 실패하는 테스트.** "두 시간 넘게 남으면 더 채우라고 묻는다"와 "여섯 곳을 채웠으면" 테스트를 바꾼다. 두 시간 넘게 남아도 한 번만 묻고 코드가 채운다. 8곳에서 멈춘다. 적게 나온 취향을 먼저, 같으면 가까운 곳. 17:00~19:30에 저녁. 그리고 Review Focus 다섯 가지.
- [ ] **Step 2:** `npx vitest run --project unit src/server/plan-course.test.ts` / Expected: 새 테스트가 FAIL
- [ ] **Step 3: 구현.** `arrange`에서 시간이 남는다는 feedback을 뺀다. 2곳과 고정 검사를 통과한 뒤에 채운다.
- [ ] **Step 4:** 전체 unit, integration, typecheck, lint / Expected: PASS
- [ ] **Step 5: Commit** `feat: Fill long days with nearby places`

### Task 2: 다시 재기

**Files:** Modify `scripts/measure-accuracy.mts`, `scripts/score.ts`, `scripts/score.test.ts`.

- 두 번째 인자로 기록 이름을 받는다(기본 `accuracy`). `... measure-accuracy.mts 60 stage5` → `measurements/stage5.jsonl`
- `summarize`에 `filledStops: { count, of } | null`을 더한다. 이유가 `FILL_REASON`인 곳을 센다.

- [ ] **Step 1:** 실패하는 `filledStops` 테스트 → 구현 → PASS. `0 accuracy`로 4단계 숫자가 그대로인지 본다.
- [ ] **Step 2:** 백그라운드로 모두 잰다. Expected: `flash` 60줄, `live` 15줄.
- [ ] **Step 3: Commit** `feat: Count places added by code`

### Task 3: 결과

**Files:** Create `docs/stage5-result.md`. Modify `README.md`, `docs/stage4-accuracy.md`(다음 단계 줄), `docs/superpowers/specs/2026-12-22-harucourse-design.md`.

- [ ] **Step 1:** 4단계와 나란히 표로 쓴다. 표마다 분모를 적는다.
- [ ] **Step 2: 전체 검사** vitest, Playwright, typecheck, lint, build / Expected: 모두 PASS. 새 검토자 한 명이 코드와 숫자를 본다.
- [ ] **Step 3: Commit** `docs: Record stage 5 result`
- [ ] **Step 4:** 사용자 승인을 받아 push와 PR. 합친 뒤 프로필 README와 Notion을 함께 고친다.
