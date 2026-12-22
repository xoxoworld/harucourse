# 2단계 A: 코스 고쳐 쓰기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 나온 코스에서 순서를 바꾸고, 한 곳만 다른 곳으로 바꾸고, 마음에 드는 곳은 고정한 채 나머지를 다시 짠다.

**Architecture:** 순서 바꾸기는 브라우저에서 기존 `buildCourse`로 시각을 다시 계산한다. 한 곳 바꾸기는 서버가 DB 후보를 그 자리에 넣어 보고 코스가 성립하는 곳만 돌려준다. 둘 다 AI를 부르지 않아 "하루 5번"을 쓰지 않는다. 나머지 다시 짜기만 AI를 쓰고, 고정한 곳이 남았는지 코드가 검사한다. 고치기에 실패하면 지금 코스를 그대로 둔다.

**Tech Stack:** 그대로. 새 패키지, DB 변경, 환경 변수 없음.

**Spec:** `docs/superpowers/specs/2026-12-22-harucourse-design.md` (2단계 중 고정, 바꾸기, 순서)

## Global Constraints

- 카드 등록과 추가 비용 없음.
- AI에는 TourAPI 정보와 사용자가 쓴 요청만 보낸다. AI는 후보 번호만 고른다.
- 브라우저가 보낸 장소 이름, 좌표, 영업시간은 믿지 않는다. 서버는 `placeId`와 머무는 시간만 받고 나머지는 DB에서 읽는다.
- 이동 시간에는 "약", 모르는 정보에는 "미확인"을 붙인다. 색만으로 구분하지 않고, 버튼은 높이 44px 이상, 키보드로 모두 쓸 수 있다.
- 브랜치 `stage2a-edit-course`에서 작업한다. push와 PR은 사용자 승인을 받은 뒤에 한다.

## Review Focus

- 12시 코스를 만들고 13시에 고침 → "이미 지난 시각입니다"로 막히지 않는다. (Task 2, 3)
- 늦게 시작하는 예시 코스(요청 10:00, 첫 장소 11:00)의 순서를 바꿨다가 되돌림 → 처음과 같은 시각이다. (Task 1)
- 순서를 바꾸면 문 닫은 시각이 됨 → 장소를 조용히 빼지 않고, 바꾸지 않은 채 이유를 보인다. (Task 1)
- AI가 고정한 곳을 빠뜨리거나 실패함 → 예시 코스로 갈아치우지 않고 지금 코스가 남는다. (Task 3)
- 다시 짜는 중에 다른 버튼을 누름 → 요청은 한 번만 가고, 늦게 온 답이 새 편집을 덮지 않는다. (Task 3)

---

### Task 1: 순서 바꾸기

**Files:**
- Create: `src/lib/edit-course.ts`
- Modify: `src/lib/course-text.ts`, `src/app/course-view.tsx`, `src/app/globals.css`
- Test: `src/lib/edit-course.test.ts`, `e2e/course.spec.ts`

**Interfaces:**
- Consumes: `buildCourse`, `Problem`, 타입 `PlannedStop`
- Produces:
  - `type EditPlace = Pick<PlannedStop, 'placeId' | 'title' | 'address' | 'taste' | 'lat' | 'lng' | 'hoursText' | 'restText' | 'reason'> & { stayMinutes: number }`
  - `toEditPlace(stop: PlannedStop): EditPlace` (`stayMinutes = end - start`)
  - `reschedule(input: { date: string; start: number; end: number }, places: EditPlace[]): { ok: true; stops: PlannedStop[] } | { ok: false; title: string; reason: Problem['reason'] }`
  - `move<T>(items: T[], index: number, by: -1 | 1): T[]`
  - `cannotVisit(title: string, reason: Problem['reason']): string` (`course-text.ts`)

- [ ] **Step 1: 실패하는 단위 테스트를 쓴다**

- 순서를 그대로 두고 `reschedule`하면 원래 `stops`와 같다. 첫 장소가 11:00에 시작하는 코스에 `start: 660`을 주고, 바꿨다가 되돌려도 같다.
- 두 곳을 바꾸면 시각과 `travel`이 새 순서로 계산되고, 첫 장소의 `travel`은 `null`이다. `reason`과 `stayMinutes`는 장소를 따라간다.
- 한 곳이라도 `closed`나 `too-late`가 되면 `ok: false`와 그 장소의 `title`, `reason`이다. 일부만 담긴 결과는 없다.
- `cannotVisit('성수연방', 'closed')` → `성수연방에 갈 수 없습니다. 그 시각에 영업하지 않습니다.` / `'too-late'` → `성수연방에 갈 수 없습니다. 끝나는 시각을 넘깁니다.`

- [ ] **Step 2: 실패하는 화면 테스트를 쓴다**

- 2번의 "성수연방 앞으로"를 누르면 1번이 되고 시각이 `12:00`으로 바뀐다. 초점은 같은 장소의 버튼에 남고(맨 앞이 되어 "앞으로"가 잠기면 "뒤로"로 간다), `role="status"`가 "성수연방을(를) 1번으로 옮겼습니다"를 알린다. 지도의 1번도 성수연방이다.
- 첫 장소의 "앞으로"와 마지막 장소의 "뒤로"는 잠겨 있다.
- 옮길 수 없으면 순서가 그대로이고 `cannotVisit` 문구가 보인다.
- 390px 폭에서 가로로 넘치지 않는다.

- [ ] **Step 3: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:e2e` / Expected: 새 테스트만 FAIL

- [ ] **Step 4: 구현한다**

`CourseView`가 `stops`를 상태로 갖는다(처음 값은 `course.stops`). `reschedule`의 `start`는 요청 시각이 아니라 **서버가 준 코스의 첫 장소 시작 시각**이며, 새 코스를 받을 때만 바뀐다. 고치면 `selected`를 비운다. 끌어서 옮기기는 만들지 않는다. 버튼이 키보드와 휴대폰에서 모두 되기 때문이다.

- [ ] **Step 5: 통과를 확인하고 Commit** — 위 두 명령과 `npm run lint`, `npm run typecheck` / Expected: PASS. `feat: Reorder stops and recalculate times`

### Task 2: 한 곳만 바꾸기

**Files:**
- Create: `src/lib/edit-request.ts`, `src/server/alternatives.ts`, `src/app/api/courses/alternatives/route.ts`
- Modify: `src/lib/course-request.ts`, `src/server/usage.ts`, `src/server/make-course.ts`, `prisma/schema.prisma`(주석만), `src/app/course-view.tsx`, `src/app/globals.css`
- Test: `src/lib/edit-request.test.ts`, `test/alternatives.int.test.ts`, `e2e/course.spec.ts`

**Interfaces:**
- Consumes: `EditPlace`, `reschedule`, `findPlaces`, `findCandidates`, `takeUsage`
- Produces:
  - `parseCourseRequest(input, now, options?: { started?: boolean })`: `started`면 "이미 지난 시각" 검사만 건너뛴다
  - `type KeptPlace = { placeId: string; stayMinutes: number }`
  - `parseAlternatives(input: unknown, now: Date): { ok: true; value: { request: CourseRequest; start: number; places: KeptPlace[]; index: number } } | { ok: false; message: string }`
  - `personKey(ip: string, salt: string): string` (`usage.ts`로 옮긴 기존 HMAC)
  - `findAlternatives(value, random?: () => number): Promise<EditPlace[]>` (최대 3곳)
  - `POST /api/courses/alternatives` → `200 { places: EditPlace[] }`, `400 | 429 | 503 { message }`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`parseAlternatives`:
- 오늘 12:00 코스를 13:00에 보내도 통과한다. 같은 입력이 `parseCourseRequest(input, now)`에서는 여전히 거절된다.
- 거절: `places`가 1~8개가 아님, `placeId`가 숫자 글이 아님, 같은 장소 두 번, `stayMinutes`가 15~180 정수가 아님, `index`가 범위 밖, `start`가 `request.start` 이상 `request.end` 미만이 아님.

`findAlternatives`(실제 DB):
- 바꿀 곳과 취향이 같고, 지금 코스에 없고, 넣었을 때 `reschedule`이 `ok: true`인 곳만 나온다. 그 시각에 닫은 곳과 뒤 일정을 늦춰 끝을 넘기는 곳은 나오지 않는다.
- 전체 이동 시간이 짧은 순서로 최대 3곳. `reason`은 빈 글, `stayMinutes`는 바꿀 곳과 같다.
- 코스의 장소가 DB에서 사라졌으면(`gone`) 빈 배열이다.

라우트:
- 한 사람이 하루 40번을 넘으면 429와 "오늘 다른 곳을 찾을 수 있는 횟수를 모두 썼습니다."이고, 장소 전체를 읽지 않는다.
- 찾기를 해도 코스 만들기 횟수(5번)와 `ai` 횟수는 줄지 않는다. IP 원문은 남지 않는다.
- `USAGE_SALT`가 없거나 DB가 멈추면 503과 안내다.

화면:
- "바꾸기"를 누르면 그 장소 아래에 후보가 이름, 영업 표시, 앞 장소에서 걸리는 "약 n분"과 함께 나오고, 고르면 그 자리만 바뀌고 시각이 다시 계산된다. 초점은 바뀐 장소의 "바꾸기"로 간다.
- 후보가 없으면 "이 자리에 맞는 다른 곳이 없습니다."
- 실패하면 이유가 보이고 코스는 그대로다.

- [ ] **Step 2: 실패를 확인한다** — Run: `docker compose up -d --wait`, `npm run test:unit`, `npm run test:int`, `npm run test:e2e` / Expected: 새 테스트만 FAIL

- [ ] **Step 3: 구현한다**

후보는 `findCandidates({ ...request, tastes: [바꿀 곳의 취향] })`에서 얻는다. 매번 섞이므로 다시 누르면 다른 곳이 나올 수 있다. 사용량 키는 `swap:` + `personKey`. 40번은 장소 전체를 읽는 요청을 반복해 무료 DB를 쓰지 못하게 하는 값이다.

- [ ] **Step 4: 통과를 확인하고 Commit** — 같은 명령과 lint, typecheck / Expected: PASS. `feat: Swap one stop without using AI`

### Task 3: 고정하고 나머지 다시 짜기

**Files:**
- Create: `src/app/api/courses/remake/route.ts`
- Modify: `src/lib/edit-request.ts`, `src/server/plan-course.ts`, `src/server/make-course.ts`, `src/app/api/courses/route.ts`, `src/app/course-view.tsx`, `src/app/globals.css`
- Test: `src/lib/edit-request.test.ts`, `src/server/plan-course.test.ts`, `test/make-course.int.test.ts`, `e2e/course.spec.ts`

**Interfaces:**
- Consumes: `KeptPlace`, `findPlaces`, `findCandidates`, `planCourse`, `AskAi`
- Produces:
  - `parseRemake(input: unknown, now: Date): { ok: true; value: { request: CourseRequest; keep: KeptPlace[]; avoid: string[] } } | { ok: false; message: string }` (`keep` 0~7곳, `avoid` 1~8곳, 서로 겹치지 않음)
  - `planCourse(request, candidates, ask, keep: KeptPlace[] = [])`
  - `remakeCourse(value, options: Options): Promise<{ ok: true; course: PlannedCourse } | { ok: false; message: string }>`
  - `aiOptions(request: Request, now: Date): Options` (`make-course.ts`, 두 라우트가 함께 쓴다)
  - `POST /api/courses/remake` → `200 PlannedCourse`, `400 | 409 | 503 { message }`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`planCourse`에 `keep`을 주면:
- `input.keep`에 고정한 곳의 번호가 있고, `system`에 "keep의 번호는 반드시 넣습니다"가 있다.
- 고정한 곳의 머무는 시간은 AI의 답이 아니라 `keep`의 값이다.
- 첫 답에 고정한 곳이 빠지면 `고정한 곳이 빠졌습니다`를 붙여 다시 묻는다. 두 답 중 고정한 곳이 더 많이 남은 쪽을 먼저 고르고, 같으면 지금처럼 장소가 많은 쪽을 쓴다.
- 끝까지 하나라도 빠지면 오류다. `keep`이 없을 때의 동작과 기존 테스트는 그대로다.

`remakeCourse`(실제 DB, 가짜 AI):
- `avoid`의 장소는 후보에 없고, `keep`의 장소는 취향이나 거리와 상관없이 후보에 한 번만 있다.
- 코스 만들기와 같은 "하루 5번"을 쓴다.
- 한도 초과, AI 실패, 후보 부족은 모두 `ok: false`이고 `message`가 "지금 코스를 그대로 둡니다."로 끝난다. 예시 코스는 나오지 않는다.

화면:
- "고정"은 `aria-pressed`로 상태를 알리고, 고정한 곳에는 "바꾸기"가 없다.
- 고정한 곳이 있으면 버튼이 "고정한 곳만 두고 다시 짜기", 없으면 "모두 다시 짜기"다. 모두 고정하면 잠기고 "모두 고정했습니다. 바꿀 곳의 고정을 풀어 주세요."가 보인다. 버튼 옆에 "하루 5번 중 1번을 씁니다"를 적는다.
- 보낸 본문의 `keep`과 `avoid`가 고정 상태와 맞는다. 다시 짠 뒤에도 고정은 남고, 예시 코스 안내와 예전 "뺀 곳" 안내는 새 결과로 바뀐다.
- 기다리는 동안 고치는 버튼이 모두 잠기고 요청은 한 번만 간다. "조건 바꾸기"는 누를 수 있고, 그 뒤에 온 답은 버린다.
- 409이면 이유가 보이고 코스와 고정이 그대로다.

- [ ] **Step 2: 실패를 확인한다** — Run: Task 2와 같은 세 명령 / Expected: 새 테스트만 FAIL

- [ ] **Step 3: 구현한다**

`makeCourse`에서 한도 확인, 후보 확인, 모델 전환을 함수 하나로 빼서 `makeCourse`와 `remakeCourse`가 함께 쓴다. `makeCourse`는 실패를 예시 코스로, `remakeCourse`는 메시지로 바꾼다. 라우트의 `maxDuration`은 90이다. 고정은 장소가 남는다는 뜻이고 시각과 순서는 바뀔 수 있으므로, 화면에 "고정한 곳도 시각은 바뀔 수 있습니다"를 적는다.

- [ ] **Step 4: 통과를 확인하고 Commit** — 같은 명령과 lint, typecheck, `npm run build` / Expected: PASS. `feat: Pin stops and replan the rest`

### Task 4: 실제로 확인하고 배포

**Files:**
- Create: `docs/stage2a-result.md`
- Modify: `README.md`

- [ ] **Step 1: 실제 키로 확인한다** — 로컬에서 동네 3곳마다 코스 1개를 만들고 2곳을 고정해 다시 짠다. AI 호출은 다시 묻기를 포함해 많아야 24번이고, 24번이 되면 멈춘다. 고정한 곳이 남은 비율, 걸린 시간, 실패를 적는다.
- [ ] **Step 2: 화면을 직접 본다** — 휴대폰 폭에서 순서 바꾸기, 바꾸기, 고정, 다시 짜기를 실제 카카오맵과 함께 확인한다.
- [ ] **Step 3: 최종 검토를 받고 Commit** — `docs: Record stage 2a result`
- [ ] **Step 4: 사용자 승인을 받는다** — push와 PR 만들기. 합치기는 사용자가 한다.
- [ ] **Step 5: 합친 뒤 실제 주소에서 확인한다** — 세 기능을 한 번씩, 공개 파일에 서버 키 없음, 오류 로그 없음. 포트폴리오 문구는 초안을 보여 주고 승인받아 고친다.

## 이 계획에 없는 것

- **팝업 등록**: 3단계의 로그인 뒤로 옮기자고 제안한다. 지금은 누가 등록했는지 알 수 없어, 공개 사이트에 아무나 가짜 팝업을 올릴 수 있다. 로그인 전에 쓰려면 곧 버릴 임시 비밀번호를 만들어야 한다.
- 장소 빼기, 머무는 시간 조절, 끌어서 옮기기, 되돌리기 버튼.
- 고친 코스 저장. 새로고침하면 사라진다(3단계).
