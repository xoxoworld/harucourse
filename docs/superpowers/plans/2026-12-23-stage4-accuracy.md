# 4단계: 정확도 평가 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI의 첫 답과 최종 코스의 위반율, 성공률, 시간, 호출 수를 재서 문서로 남긴다.

**Architecture:** `makeCourse`에 넘기는 `ask`와 `backup`을 기록하는 함수로 감싸 JSONL로 남긴다. 채점은 기록만 읽는 별도 코드가 한다. 앱 코드(`src/`)는 바꾸지 않는다.

**Tech Stack:** 그대로(tsx, Vitest). 새 패키지 없음.

**Spec:** `docs/superpowers/specs/2026-12-23-accuracy-design.md`

## Global Constraints

- 비용 0원. Gemini 요청은 이 단계 전체에서 250번을 넘기지 않는다(Flash-Lite 하루 한도 500의 절반).
- 키는 출력하거나 기록하지 않는다. 기록에는 `createGemini`가 이미 키를 지운 오류 글만 넣는다.
- `src/`는 바꾸지 않는다. 커밋에 Claude 표시를 넣지 않는다. push와 PR은 사용자 승인을 받은 뒤에 한다.
- Helium은 분당 5번(12.5초 간격), Flash-Lite는 4.5초 간격으로 부른다.
- 나쁜 숫자를 빼거나 조건을 바꿔 다시 재지 않는다. 다시 쟀으면 둘 다 적는다.

## Review Focus

- 중간에 멈추고 다시 실행함 → 이미 잰 조건을 다시 묻지 않고, 반쯤 쓰인 마지막 줄 때문에 죽지 않는다. (Task 2)
- Flash-Lite 하루 한도가 참 → 실패로 세지 않고 멈추며, 어디까지 쟀는지 말한다. (Task 2)
- 두 번째 질문이 503으로 실패함 → 첫 답의 위반은 그대로 세어진다. (Task 1)
- 같은 질문을 다른 모델에 다시 물음 → 첫 답을 두 번 세지 않는다. (Task 1)
- AI 코스가 하나도 없음 → 0으로 나누지 않고 "없음"으로 나온다. (Task 1)

---

### Task 1: 채점

**Files:** Create `scripts/score.ts`, `scripts/score.test.ts`. Modify `vitest.config.ts`(unit의 include에 `scripts/**/*.test.ts`).

**Interfaces — Produces:**
- `type Ask = { model: string; input: string; seconds: number; picks?: Suggestion[]; error?: string }`
- `type Entry = { set: 'flash' | 'live'; index: number; request: CourseRequest; asks: Ask[]; result: CourseResult }`
- `checkStops(request, stops: PlannedStop[]): string[]` — 최종 코스의 위반. `buildCourse`와 `travelBetween`을 가져오지 않는다.
- `firstAnswer(asks: Ask[]): { picks: number; violations: string[]; idle: boolean } | null`
- `summarize(entries: Entry[])` — 묶음 하나의 숫자. 나눌 것이 없으면 `null`.

- [ ] **Step 1: 실패하는 테스트.** `checkStops`: 맞는 코스 → `[]`. 하나씩 어긋난 코스 → 시작 전, 끝 시각 초과, 같은 곳 두 번, 머무는 시간 14분, 영업 전, 준비시간에 걸침, 마지막 주문 뒤 도착, 쉬는 날, 이동 시간보다 짧은 간격, 읽지 못한 글을 `open`으로 표시 — 각각 위반 1개. `firstAnswer`: 두 번째 입력의 `problems`를 센다, 두 번째 질문이 오류여도 센다, 첫 질문을 다른 모델에 다시 물어도 한 번만 센다, "분이 남습니다"는 위반이 아니라 `idle`, 답이 없으면 `null`. `summarize([])` → 비율이 모두 `null`.
- [ ] **Step 2:** `npx vitest run --project unit scripts` / Expected: 모듈이 없어 FAIL
- [ ] **Step 3: 구현.** 거리는 등장방형 근사로 따로 계산하고, 걷기는 1.3배 · 분당 67m, 30분을 넘으면 `15 + km × 3`분. 두 계산의 반올림 차이 1분은 봐준다. 두 번째 질문은 입력에 `previous`가 있는 것이다.
- [ ] **Step 4:** 같은 명령 / Expected: PASS. 전체 unit, typecheck, lint도 PASS
- [ ] **Step 5: Commit** `feat: Score AI answers and final courses`

### Task 2: 측정하고 기록하기

**Files:** Create `scripts/measure-accuracy.mts`. Delete `scripts/measure-courses.mts`(대신함. `docs/stage1b-result.md`의 명령 줄에 "4단계에서 `measure-accuracy.mts`로 바꿈"을 적는다). Modify `.gitignore`(`measurements/`).

**Interfaces — Consumes:** `Ask`, `Entry`, `summarize`(Task 1), `makeCourse(request, options)`, `createGemini(key, model, timeout)`.

- `npx tsx --env-file=.env --env-file=.env.local scripts/measure-accuracy.mts [묶음마다 잴 수]` — 재고, 끝에 채점표를 찍는다.
- `... scripts/measure-accuracy.mts 0` — 묻지 않고 채점만 한다.

조건: `AREAS` × `['2027-01-04', '2027-01-09', '2027-01-10', '2027-03-01']` × `[[10,14],[12,19],[11,21],[17,22],[14,18]]`시. 취향은 `(동네+날짜+시간대 순번) % 4`로 `[food,cafe]`, `[shopping,food]`, `[culture,food,cafe]`, `[shopping,food,cafe,culture]`. 요청은 순번이 3의 배수면 `조용하고 덜 걷는 코스`, 아니면 빈 글. `live`는 순번 0, 4, 8 … 56의 15가지.

옵션: `flash`는 `ask` = Flash-Lite, `backup` 없음(503이면 앱이 2초 뒤 같은 모델에 한 번 더 묻는다). `live`는 `ask` = Helium(12초), `backup` = Flash-Lite. `ip`는 조건마다 다르게, `dailyLimit`은 10000.

- [ ] **Step 1: 스크립트를 쓴다.** 한 조건이 끝날 때마다 한 줄을 덧붙인다. 읽을 수 없는 마지막 줄은 버린다. Flash-Lite가 429를 답한 조건은 기록하지 않고 멈춘다.
- [ ] **Step 2: 2가지씩만 재 본다.** Expected: 4줄이 생기고 채점표가 나온다. 다시 실행하면 AI를 부르지 않는다. 마지막 줄을 반으로 자르고 `0`으로 실행해도 표가 나온다(자르기 전 파일로 되돌린다). 기록에 키가 없다.
- [ ] **Step 3: 전부 잰다**(백그라운드, 15분쯤). Expected: `flash` 60줄, `live` 15줄. 못 채우면 채운 수를 적는다.
- [ ] **Step 4: Commit** `feat: Measure first answers and final courses`

### Task 3: 원문 대조와 결과

**Files:** Create `docs/stage4-accuracy.md`. Modify `README.md`, `docs/superpowers/specs/2026-12-22-harucourse-design.md`의 4단계 줄.

- [ ] **Step 1:** 최종 코스에서 글이 서로 다른 30곳을 뽑아(영업으로 판단한 25곳, 미확인 5곳) 원문, 날짜, 코드의 판단을 나란히 보고 하나씩 맞춰 본다. 틀린 것은 모두 적는다.
- [ ] **Step 2:** 결과를 쓴다. 표마다 분모를 적는다(예: "203곳 중 12곳"). 한계도 적는다.
- [ ] **Step 3: 전체 검사** vitest, Playwright, typecheck, lint, build / Expected: 모두 PASS. 새 검토자 한 명이 채점 코드와 문서의 숫자를 기록과 맞춰 본다.
- [ ] **Step 4: Commit** `docs: Record stage 4 accuracy`
- [ ] **Step 5:** 사용자 승인을 받아 push와 PR. DB 변경은 없다. 합친 뒤 프로필 README와 Notion을 함께 고친다.
