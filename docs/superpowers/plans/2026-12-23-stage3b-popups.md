# 3단계 B: 팝업 등록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인한 사람이 팝업을 등록하면, 방문일이 기간 안일 때 그 사람의 코스에 들어간다.

**Architecture:** 팝업은 새 표 `popups`에 둔다. `findPlaces`와 `findCandidates`가 사용자 번호를 받아 그 사람의 팝업을 `Candidate`로 바꿔 합치므로, 짜기 · 바꾸기 · 저장의 나머지 코드는 팝업을 다른 장소와 똑같이 다룬다. 장소 번호는 숫자, 팝업 번호는 uuid라 겹치지 않는다.

**Tech Stack:** 그대로. 새 패키지 없음.

**Spec:** `docs/superpowers/specs/2026-12-23-popups-design.md`

## Global Constraints

- 카드 등록과 추가 비용 없음. 비밀값은 출력하거나 기록하지 않는다.
- 한 사람당 50개, 역 반경 1km, 이름 40자까지.
- 남의 팝업은 있는지조차 알리지 않는다(404, 또는 "정보가 없어진 곳").
- 링크는 `http:`나 `https:`만 받고, `PlannedStop`과 `EditPlace`에 넣지 않는다.
- 로그인하지 않은 사람의 화면과 결과는 바뀌지 않는다.
- 버튼 높이 44px 이상, 키보드로 모두 사용, 390px에서 가로로 넘치지 않음. 지금의 지하철 안내판 모양을 따른다.
- 새 Next API를 쓰기 전에 `node_modules/next/dist/docs/`를 읽는다.
- 브랜치 `stage3b-popups`. push와 PR은 사용자 승인을 받은 뒤에 한다. 커밋에 Claude 표시를 넣지 않는다.
- 통합 테스트와 화면 테스트를 동시에 돌릴 때는 `DATABASE_URL_TEST`로 DB를 나눈다.

## Review Focus

- 코스를 펼쳐 둔 사이 팝업 기간을 줄이거나 지움 → 저장이 409로 거절되고 이유가 보인다. (Task 2)
- 남의 팝업 번호를 코스 요청에 섞음 → 없는 곳으로 다룬다. (Task 2)
- 로그인이 풀린 뒤 팝업을 고정하고 다시 짬 → 오류 화면이 아니라 이유가 나오고 코스가 남는다. (Task 2)
- 한국 시각 0시 30분에 오늘 끝나는 팝업을 등록함 → 된다. 어제 끝난 것은 안 된다. (Task 1)
- 카카오맵이 안 뜸 → 방향 버튼과 거리 글만으로 위치를 정할 수 있다. (Task 3)

---

### Task 1: 팝업 저장 API

**Files:**
- Create: `src/lib/popup-request.ts`, `src/server/popups.ts`, `src/app/api/popups/route.ts`, `src/app/api/popups/[id]/route.ts`, 마이그레이션 `popup`
- Modify: `prisma/schema.prisma`, `src/lib/areas.ts`, `src/server/candidates.ts`(반경 상수만)
- Test: `src/lib/popup-request.test.ts`, `test/popups.int.test.ts`

**Interfaces:**
- Consumes: `withUser`, `dateRange(now).first`(한국의 오늘), `straightKm`
- Produces:
  - 표 `Popup { id uuid, userId, title, lat, lng, firstDay String, lastDay String, opens Int?, closes Int?, url String?, createdAt }`, `userId` 색인, 사용자를 지우면 같이 지워짐. 날짜는 `YYYY-MM-DD`, 시각은 0시부터 지난 분
  - `areas.ts`: `RADIUS_KM = 1`, `areaAt(point: Point): Area | undefined`
  - `type PopupInput = { title: string; lat: number; lng: number; firstDay: string; lastDay: string; opens: number | null; closes: number | null; url: string | null }`
  - `parsePopup(input: unknown, now: Date): { ok: true; value: PopupInput } | { ok: false; message: string }`
  - `savePopup(userId, value: PopupInput, id?: string): Promise<{ ok: true; id: string } | { ok: false; status: 404 | 409; message: string }>`
  - `listPopups(userId)`(끝나는 날이 늦은 순), `getPopup(userId, id)`, `deletePopup(userId, id): Promise<boolean>`
  - `POST /api/popups`, `PUT /api/popups/[id]` → `200 { id }`, `400 | 401 | 404 | 409 | 503 { message }`; `DELETE /api/popups/[id]` → `204`, `401 | 404 | 503`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

단위(`now`는 `2027-01-03T15:30:00Z`, 한국 1월 4일 0시 30분):
- 앞뒤 빈칸을 뺀 이름 1~40자. `<`나 `http`가 든 이름은 거절한다.
- `lastDay`가 `2027-01-04`면 되고 `2027-01-03`이면 `이미 끝난 팝업입니다.` `lastDay < firstDay`면 `끝나는 날이 시작하는 날보다 빠릅니다.`
- 시각은 둘 다 있거나 둘 다 없고, 0~1440의 30분 단위이며 `opens < closes`다. 하나만 있으면 `여는 시각과 닫는 시각을 모두 골라 주세요.`
- `url`은 빈 글이면 `null`. `https://a.kr`은 되고 `javascript:alert(1)`, `a.kr`, 501자는 `링크는 http나 https로 시작하는 주소만 쓸 수 있습니다.`
- 성수역은 되고, 역에서 1010m 북쪽은 `성수, 홍대, 종로의 역에서 1km 안을 골라 주세요.`

통합: 만들고 고치고 지운다. 남의 것은 고치기 · 지우기 · 읽기가 모두 안 되고 그대로 남는다. 51번째는 409 `팝업은 50개까지 등록할 수 있습니다.` 로그인하지 않으면 401. uuid가 아닌 번호는 404. 사용자를 지우면 팝업도 없다.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:int` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — `saved-courses.ts`와 `api/saved`의 모양을 따른다. 개수 제한도 같은 방식(`count` 뒤 `create`)이다.
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, lint, typecheck / Expected: PASS. `feat: Store popups per user`

### Task 2: 코스에 내 팝업 넣기

**Files:**
- Modify: `src/lib/course-request.ts`, `src/lib/edit-request.ts`, `src/lib/edit-course.ts`, `src/lib/course-text.ts`, `src/server/{candidates,plan-course,make-course,alternatives,saved-courses}.ts`, `src/app/api/courses/{route,alternatives/route,remake/route}.ts`, `src/app/stop-item.tsx`, `scripts/measure-courses.mts`
- Test: `test/popup-course.int.test.ts`, `test/candidates.int.test.ts`, `src/lib/{edit-course,edit-request,course-text}.test.ts`, `src/server/plan-course.test.ts`

**Interfaces:**
- Consumes: 표 `Popup`, `getUser(headers)`
- Produces:
  - `TASTES`에 `'popup'`(맨 뒤), 이름 `팝업`. `measure-courses.mts`는 팝업을 빼고 잰다.
  - `Candidate`, `EditPlace`, `PlannedStop`에 `until?: string`(팝업의 `lastDay`). 예전에 저장한 코스에는 없으므로 선택이다.
  - `findPlaces(ids: string[], mine?: { userId: string; date: string }): Promise<Candidate[]>`: `mine`이 있을 때만 그날 여는 내 팝업도 찾는다.
  - `findCandidates(request, options?: { userId?: string | null; random?: () => number })`
  - `makeCourse`, `remakeCourse`의 `Options`와 `findAlternatives`의 입력에 `userId?: string | null`
  - `untilText(until: string): string` → `'2026-12-28'`은 `12/28까지`
  - `placeId`는 숫자 1~20자 또는 uuid

- [ ] **Step 1: 실패하는 테스트를 쓴다**

통합(`date: '2027-01-04'`, 성수):
- 내 팝업이 `firstDay`나 `lastDay` 당일이면 후보이고, 하루 전에 끝났거나 하루 뒤에 시작하면 아니다. 남의 팝업, 다른 동네 팝업, 취향에 `popup`이 없을 때, `userId`가 없을 때도 아니다.
- 후보의 모양: `taste: 'popup'`, `until: lastDay`, `address: '지도에서 고른 위치'`, 시각이 있으면 `hoursText: '11:00~20:00'`, 없으면 `null`, `restText: null`. 링크는 어디에도 없다.
- AI 코스, 바꾸기, 고정하고 다시 짜기, 저장이 팝업으로 되고 저장된 `stops`에 `until`이 있다.
- 코스를 만든 뒤 `lastDay`를 어제로 바꾸면 저장은 409 `정보가 없어진 곳이 있어 저장하지 못했습니다. 그 자리를 바꿔 주세요.` 남의 팝업 번호로 저장해도 같다.
- `userId` 없이 팝업을 고정하고 다시 짜면 `고정한 곳의 정보가 없어져 지금 코스를 그대로 둡니다.`

단위: `reschedule`, `toEditPlace`, `arrange`가 `until`을 지킨다. `untilText`. uuid `placeId`는 되고 `abc`는 안 된다.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:int` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — 세 경로는 `try` 안에서 `getUser(request.headers)`를 부른다. 로그인 쿠키가 없으면 DB를 읽지 않는다. 팝업도 다른 장소처럼 영업시간과 반경을 거르는 같은 코드를 지난다. `StopItem`은 `until`이 있으면 `untilText`를 보인다.
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, lint, typecheck / Expected: PASS. `feat: Put my popups into courses`

### Task 3: 내 팝업 화면

**Files:**
- Create: `src/app/popups/page.tsx`, `src/app/popups/new/page.tsx`, `src/app/popups/[id]/page.tsx`, `src/app/popup-form.tsx`, `src/app/location-picker.tsx`, `src/app/kakao-sdk.ts`
- Modify: `src/app/course-map.tsx`(SDK 부분을 옮김), `src/app/course-form.tsx`, `src/app/course-planner.tsx`, `src/app/courses/page.tsx`, `src/app/privacy/page.tsx`, `src/app/globals.css`, `src/lib/course-text.ts`, `e2e/fake-map.ts`
- Test: `e2e/popups.spec.ts`, `src/lib/course-text.test.ts`

**Interfaces:**
- Consumes: Task 1의 함수와 API, `Account`, `SignInPrompt`
- Produces:
  - `kakao-sdk.ts`: `loadSdk(): Promise<KakaoMaps>`와 형식. `event.addListener`, `LatLng.getLat/getLng`, `CustomOverlay.setPosition`을 더한다. 가짜 지도도 같이 맞추고, 가짜는 누른 자리를 테스트가 정할 수 있게 한다.
  - `LocationPicker({ value: Point | null, onChange: (point: Point) => void })`
  - `fromStation(point: Point): string` → 역 좌표 자체는 `성수역`, 북쪽 100m는 `성수역에서 북쪽으로 약 100m`. 여덟 방향, 10m 단위. 1km 밖이면 `역에서 1km가 넘습니다`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

화면:
- 로그인하지 않으면 취향에 "팝업"이 없고 `/popups`에는 로그인 버튼이 있다. 로그인하면 "팝업"과 "내 팝업" 링크가 보인다.
- 등록: 이름, 기간, 지도에서 위치를 고르고 저장하면 목록에 이름, 기간, `성수역에서 …`이 보인다. 링크는 새 창으로 열리고 `rel="noopener noreferrer"`다.
- 위치를 고르지 않고 저장하면 `지도에서 위치를 골라 주세요.`이고 요청이 가지 않는다.
- 키보드만으로 등록한다: 동네를 고르고 "북쪽으로", "동쪽으로" 같은 버튼(한 번에 50m)으로 옮기면 거리 글이 바뀐다. 지도 스크립트를 막아도 똑같이 된다.
- 고치면 원래 값이 채워져 있고, 삭제는 한 번 더 눌러야 된다. 끝난 팝업은 목록에 `끝남`으로 남는다. 남의 팝업 주소는 `등록한 팝업을 찾지 못했습니다.`
- 서버가 거절하면 이유가 보이고 쓴 내용이 남는다. 두 번 빨리 눌러도 하나만 생긴다.
- 실제 DB에 팝업과 코스를 넣고 공유 주소를 열면 이름과 `까지`가 보이고, 링크 주소는 HTML 어디에도 없다.
- `/privacy`에 `등록한 팝업`이 있다. 모든 새 화면이 390px에서 넘치지 않는다.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:e2e` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — "팝업" 칸은 `Suspense` 안에서 `use(account)`로 보여, 로그인 확인을 기다리는 동안에도 나머지 조건을 쓸 수 있게 한다. "내 팝업" 링크는 좁은 머리 부분 대신 이 칸 옆과 "내 코스" 아래에 둔다. 이름 칸 아래에 `개인정보를 쓰지 마세요. 코스를 짤 때 구글 AI로 보냅니다.`를 둔다. 개인정보 안내의 "저장하는 것", "밖으로 보내는 것", "공유", "탈퇴"를 고친다.
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, `npm run test:int`, lint, typecheck, build / Expected: PASS. `feat: Register popups on a map`

### Task 4: 실제 확인과 마무리

**Files:**
- Create: `docs/stage3b-result.md`
- Modify: `README.md`, `docs/superpowers/specs/2026-12-22-harucourse-design.md`의 3단계 줄

- [ ] **Step 1: 로컬에서 실제 카카오맵과 AI로 확인한다** — 390px에서 지도를 눌러 팝업을 등록하고, 팝업을 넣은 코스를 만든다. AI 호출은 최대 3번. 로그인이 필요한 부분은 사용자가 한다.
- [ ] **Step 2: 전체 검사** — unit, int, e2e, lint, typecheck, build / Expected: 모두 PASS. 새 검토자가 브랜치 전체를 검토하고 한 번 고친다.
- [ ] **Step 3: 결과와 README를 쓰고 Commit** — `docs: Record stage 3b result`
- [ ] **Step 4: 사용자 승인을 받아 push와 PR.** 합치기 **전에** 사용자가 PowerShell 창에서 `npm run db:deploy`를 실행한다. 표를 더하기만 하므로 운영 중인 코드는 영향이 없다.
- [ ] **Step 5: 배포 뒤** 실제 사이트를 확인하고, 프로필 README와 Notion을 함께 고친다.
