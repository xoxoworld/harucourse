# 3단계 A: 로그인, 저장, 공유 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 구글로 로그인해 코스를 저장하고, "내 코스"에서 다시 보고, 로그인 없이 볼 수 있는 링크로 공유한다.

**Architecture:** 로그인은 Better Auth가 맡고 사용자와 세션은 기존 Postgres에 둔다. 저장할 때 브라우저는 장소 번호와 머무는 시간만 보내고, 서버가 DB에서 장소를 읽어 `reschedule`로 다시 검사한 결과를 그대로 저장한다. 공유는 기본이 꺼짐이고, 켜면 추측할 수 없는 주소가 생기고 끄면 그 주소는 영영 죽는다.

**Tech Stack:** 그대로 + `better-auth` 1.7 하나(Next 16, Prisma 7, Zod 4 지원 확인). 로그인을 직접 만들면 state, 쿠키, 세션 폐기를 모두 스스로 지켜야 해서 라이브러리를 쓴다.

**Spec:** `docs/superpowers/specs/2026-12-22-harucourse-design.md` (3단계 중 로그인, 내 코스, 공유 링크)

## 범위

- 팝업 등록은 **3단계 B**로 따로 계획한다. 로그인이 먼저 있어야 하고, 지도에서 찍기와 AI 후보에 섞기는 별개의 일이다.
- "예시 코스"는 1단계에서 만든 것(AI를 쓸 수 없을 때 나오는 코스)으로 채워졌다고 본다. 따로 모아 보여 주는 화면은 만들지 않는다.
- 저장한 코스는 읽기, 공유, 삭제만 된다. 저장한 뒤 다시 고치기, 이름 붙이기, 공동 편집은 만들지 않는다.

## Global Constraints

- 카드 등록과 추가 비용 없음. 구글 로그인은 `openid`, `email`, `profile`만 요청한다. 이 범위만 쓰면 게시 상태가 "테스트"여도 사용자 등록이나 경고 없이 누구나 로그인하고 7일 만료도 없다(Google 도움말 15549945, 2026-12-23 확인).
- 브라우저가 보낸 이름, 좌표, 영업시간, 시각, 이유 글은 저장하지 않는다. 한 줄 요청(`note`)도 저장하지 않는다. 공유 화면에 남이 쓴 글이나 링크가 나올 길을 없앤다.
- 저장하는 개인정보는 구글의 이름과 이메일뿐이다. 구글 토큰, 프로필 사진, IP, 브라우저 정보는 DB에 남기지 않는다.
- 남의 코스는 있는지조차 알리지 않는다(404).
- 새 환경 변수가 없으면 로그인과 저장 버튼이 보이지 않을 뿐, 지금 기능은 그대로 된다. 빌드와 Vercel 미리보기도 깨지지 않는다.
- 버튼 높이 44px 이상, 키보드로 모두 사용, 390px에서 가로로 넘치지 않음. 지금의 지하철 안내판 모양을 따른다.
- 새 Next API를 쓰기 전에 `node_modules/next/dist/docs/`에서 해당 문서를 읽는다.
- 브랜치 `stage3a-save-share`. push와 PR은 사용자 승인을 받은 뒤에 한다. 커밋에 Claude 표시를 넣지 않는다.

## Review Focus

- 로그인하지 않고 "저장"을 누름 → 구글에 다녀와도 고친 코스가 남아 있고 한 번만 저장된다. 구글에서 취소해도 코스는 남는다. (Task 3)
- 카카오톡 안에서 열린 화면에서 로그인함 → 구글이 내장 브라우저를 막으므로, 막힌 구글 화면으로 보내지 않고 다른 브라우저로 열라고 안내한다. (Task 3)
- 남의 코스 번호로 읽기, 공유, 삭제를 시도함 → 모두 404이고 아무것도 바뀌지 않는다. (Task 2, 4)
- 공유를 껐다가 다시 켬 → 예전 주소는 열리지 않고 새 주소가 생긴다. (Task 4)
- 공유한 뒤 가게 정보가 바뀌거나 사라짐 → 화면은 저장한 때의 내용이며 언제 저장한 것인지 보인다. (Task 4)

---

### Task 1: 구글 로그인과 탈퇴

**Files:**
- Create: `src/server/auth.ts`, `src/lib/auth-client.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/account-menu.tsx`, `src/app/privacy/page.tsx`, `test/setup/auth.ts`, 마이그레이션 `auth`
- Modify: `prisma/schema.prisma`, `src/app/layout.tsx`, `src/app/globals.css`, `.env.example`, `package.json`, `playwright.config.ts`
- Test: `test/auth.int.test.ts`, `e2e/account.spec.ts`

**Interfaces:**
- Produces:
  - `getAuth()`: `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` 중 하나라도 없으면 `null`. 모듈을 불러올 때가 아니라 처음 부를 때 만든다.
  - `getUser(headers: Headers): Promise<{ id: string; name: string } | null>`: 설정이 없거나 로그인하지 않았으면 `null`
  - 표 `user`, `session`, `account`, `verification` (Better Auth 기본 모양, 사용자를 지우면 나머지도 지워짐)
  - `test/setup/auth.ts`: `testUtils` 플러그인을 붙인 테스트 전용 인스턴스와 `signIn(): Promise<{ user, headers, cookies }>`. 운영 코드에는 `testUtils`를 넣지 않는다.
  - npm script `db:deploy`: `.env.neon`으로 `prisma migrate deploy`만 한다. 장소는 건드리지 않는다.

- [ ] **Step 1: 실패하는 통합 테스트를 쓴다**

구글의 토큰 주소만 가짜 `fetch`로 바꾸고, `/api/auth/sign-in/social` → `/api/auth/callback/google`을 실제 처리기로 지나간다.
- 구글로 보내는 주소의 `scope`는 `openid`, `email`, `profile`뿐이다.
- 로그인하면 사용자 한 명과 세션이 생기고, 다시 로그인해도 사용자는 한 명이다.
- DB의 `account`에 `accessToken`, `refreshToken`, `idToken`이 없고, `session`에 `ipAddress`, `userAgent`가 없고, `user.image`가 없다. **두 번째 로그인 뒤에도** 없다.
- `state`가 다르면 세션이 생기지 않는다.
- 만든 지 하루가 넘은 세션으로도 탈퇴되고, 탈퇴하면 네 표에 그 사람의 줄이 없다.
- 환경 변수가 없으면 `getAuth()`와 `getUser()`는 `null`이고 `/api/auth/*`는 404다.
- 다른 사이트 주소를 `callbackURL`로 주면 거절한다.

- [ ] **Step 2: 실패하는 화면 테스트를 쓴다**

- 로그인하지 않으면 머리 부분에 "구글로 로그인"이, 로그인하면 이름, "내 코스", "로그아웃"이 보인다.
- `/privacy`에 저장하는 것(이름, 이메일, 저장한 코스), 저장하지 않는 것, 한 줄 요청이 구글 AI로 간다는 것, 탈퇴 방법이 있고 모든 화면의 아래쪽에서 갈 수 있다.
- "탈퇴"는 한 번 더 눌러야 되고(브라우저 대화 상자를 쓰지 않는다), 끝나면 로그인하지 않은 첫 화면이다.
- 로그인 여부를 읽는 동안에도 조건 입력은 바로 쓸 수 있다.

- [ ] **Step 3: 실패를 확인한다** — Run: `npm run test:int`, `npm run test:e2e` / Expected: 새 테스트만 FAIL

- [ ] **Step 4: 구현한다**

토큰, 사진, 브라우저 정보는 Better Auth의 `databaseHooks`에서 저장 전에 비운다. IP는 `disableIpTracking`으로 끈다. 그러면 라이브러리의 요청 횟수 제한도 꺼지는데, 비밀번호 로그인이 없어 맞혀 볼 것이 없으므로 받아들인다. 메뉴는 `Suspense` 안의 서버 컴포넌트로 둔다. Playwright 서버는 `_test` DB와 가짜 로그인 값을 쓰고 시작 전에 `test/setup/migrate.ts`를 실행한다.

- [ ] **Step 5: 통과를 확인하고 Commit** — 위 두 명령, `npm run test:unit`, `npm run lint`, `npm run typecheck`, 그리고 새 환경 변수 없이 `npm run build` / Expected: PASS. `feat: Sign in with Google`

### Task 2: 코스 저장 API

**Files:**
- Create: `src/server/saved-courses.ts`, `src/app/api/saved/route.ts`, `src/app/api/saved/[id]/route.ts`, 마이그레이션 `saved_course`
- Modify: `prisma/schema.prisma`, `src/lib/edit-request.ts`
- Test: `src/lib/edit-request.test.ts`, `test/saved-courses.int.test.ts`

**Interfaces:**
- Consumes: `getUser`, `findPlaces`, `reschedule`, `cannotVisit`, `KeptPlace`
- Produces:
  - 표 `SavedCourse { id uuid, userId, areaId, date, start, end, stops Json, shareId String? @unique, createdAt, updatedAt }`, `userId`에 색인, 사용자를 지우면 같이 지워짐
  - `parseSave(input, now): { ok: true; value: { id?: string; request; start; places } } | { ok: false; message }` (`parseAlternatives`와 같은 검사, `index` 대신 선택인 uuid `id`)
  - `saveCourse(userId, value): Promise<{ ok: true; id: string } | { ok: false; status: 404 | 409; message: string }>`
  - `listCourses(userId)`, `getCourse(userId, id)`, `deleteCourse(userId, id): Promise<boolean>`
  - `type SavedView = { id; areaId; date; start; end; stops: PlannedStop[]; shareId: string | null; updatedAt: Date }`
  - `POST /api/saved` → `200 { id }`, `400 | 401 | 404 | 409 | 503 { message }`; `DELETE /api/saved/[id]` → `204`, `401 | 404 | 503`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

- 저장된 `stops`의 이름, 좌표, 시각은 DB의 장소로 서버가 계산한 것이다. 요청에 가짜 `title`, `reason`, `note`를 섞어도 어디에도 저장되지 않는다.
- 같은 화면에서 고친 뒤 `id`와 함께 다시 저장하면 줄이 늘지 않고 바뀐다. 이미 공유한 코스면 `shareId`는 그대로다.
- 남의 `id`로 저장하거나 지우면 404이고 그 코스는 그대로다. 없는 `id`도 똑같은 404다.
- 장소가 사라졌으면 409 `정보가 없어진 곳이 있어 저장하지 못했습니다. 그 자리를 바꿔 주세요.`, 갈 수 없는 시각이면 409와 `cannotVisit` 문구다.
- 51번째 코스는 409 `코스는 50개까지 저장할 수 있습니다. 내 코스에서 지우고 다시 저장해 주세요.` 이미 저장한 코스를 고치는 것은 50개여도 된다.
- 오늘 12시 코스를 13시에 저장할 수 있다. 로그인하지 않으면 401, DB가 멈추면 503이다.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:int` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — 읽기와 쓰기의 조건에 언제나 `userId`를 함께 넣는다. 먼저 읽고 주인을 비교하지 않는다. 50개 검사는 동시에 누르면 한두 개 넘을 수 있고, 그대로 둔다(`shortcut:` 주석).
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, lint, typecheck / Expected: PASS. `feat: Save courses to an account`

### Task 3: 저장 버튼과 로그인 다녀오기

**Files:**
- Create: `src/lib/course-draft.ts`
- Modify: `src/app/course-planner.tsx`, `src/app/course-view.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- Test: `src/lib/course-draft.test.ts`, `e2e/save.spec.ts`

**Interfaces:**
- Consumes: `POST /api/saved`, `getUser`, `authClient.signIn.social`
- Produces:
  - `type Draft = { request: CourseRequest; course: CourseResult; savedAt: number }`
  - `keepDraft(storage: Storage, draft: Draft): boolean`, `takeDraft(storage: Storage, now: number): Draft | null` (읽으면 지운다. 1시간이 지났거나 모양이 다르면 `null`)
  - `isInAppBrowser(userAgent: string): boolean` (`KAKAOTALK`, `Instagram`, `FBAN`, `FBAV`, `NAVER(inapp`, `Line/`)
  - `CourseView`의 새 prop `account: 'on' | 'signed-out' | 'off'`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

단위: `takeDraft`는 두 번째에는 `null`이다. 깨진 JSON, 지난 배포의 모양, 저장소를 쓸 수 없는 브라우저에서 오류를 던지지 않는다.

화면(구글 주소와 `/api/saved`는 가로챈다):
- 로그인한 사람이 "이 코스 저장"을 누르면 요청은 한 번만 가고 "저장했습니다."와 "내 코스에서 보기" 링크가 나온다. 고친 뒤에는 "바뀐 코스 저장"이 되고 같은 `id`로 보낸다.
- 로그인하지 않은 사람은 "로그인하고 저장"이다. 순서를 바꾼 뒤 누르고 돌아오면 **바꾼 순서 그대로** 보이고, 자동으로 한 번 저장된다. 새로 고침해도 또 저장되지 않는다.
- 구글에서 취소하고 돌아오면 코스가 보이고 `로그인하지 않아 저장하지 않았습니다.`가 나온다.
- 내장 브라우저에서는 구글로 가지 않고 `이 화면에서는 구글 로그인이 되지 않습니다. 메뉴에서 다른 브라우저로 열어 주세요.`가 나온다.
- 401이면(그사이 로그아웃됨) 코스를 둔 채 로그인하고 저장하도록 바뀐다. 409와 503은 받은 문구를 보인다.
- `account="off"`면 저장 버튼이 없다.
- 다시 짜는 중에는 저장이 잠기고, 저장하는 중에는 고치기가 잠긴다(지금의 `busy`를 같이 쓴다).

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:e2e` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — 초안에는 고정 표시를 넣지 않는다. 자동 저장은 돌아온 주소의 표시(`?login=done`)가 있을 때만 하고, 표시는 바로 주소에서 지운다. 저장소에 쓰지 못하면 로그인으로 보내지 않고 `이 브라우저에서는 로그인한 뒤 코스를 다시 만들어야 합니다.`를 보인다.
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, lint, typecheck / Expected: PASS. `feat: Save a course after signing in`

### Task 4: 내 코스와 공유 링크

**Files:**
- Create: `src/app/courses/page.tsx`, `src/app/courses/[id]/page.tsx`, `src/app/s/[shareId]/page.tsx`, `src/app/saved-course.tsx`, `src/app/stop-details.tsx`, `src/app/api/saved/[id]/share/route.ts`
- Modify: `src/server/saved-courses.ts`, `src/app/course-view.tsx`, `src/app/globals.css`
- Test: `test/saved-courses.int.test.ts`, `e2e/share.spec.ts`

**Interfaces:**
- Consumes: Task 2의 함수, `CourseMap`
- Produces:
  - `StopDetails({ stop }: { stop: PlannedStop })`: 시각, 이름, 영업 표시, 영업시간 안내, 주소. `CourseView`와 공유 화면이 함께 쓴다. `CourseView`의 모양과 기존 테스트는 바뀌지 않는다.
  - `setShared(userId, id, on: boolean): Promise<{ shareId: string | null } | null>`: 이미 켜져 있으면 같은 주소, 끄면 `null`, 다시 켜면 새 `randomUUID()`. 내 코스가 아니면 `null`
  - `getShared(shareId: string): Promise<Omit<SavedView, 'id' | 'shareId'> | null>`
  - `PUT | DELETE /api/saved/[id]/share` → `200 { shareId }`, `401 | 404 | 503`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

통합: 켜기를 두 번 해도 주소가 같다. 끄면 예전 주소로 읽을 수 없고, 다시 켜면 다른 주소다. 남의 코스는 켜지도 끄지도 못한다. `getShared`의 결과에 사용자와 코스 `id`가 없다. uuid가 아닌 주소는 DB 오류가 아니라 `null`이다.

화면:
- "내 코스"는 최근에 저장한 순서로 동네, 날짜, 시간, 장소 이름을 보인다. 없으면 `저장한 코스가 없습니다.`와 코스 만들기 링크, 로그인하지 않았으면 로그인 버튼이다.
- 코스에서 "공유 링크 만들기"를 누르면 주소와 "복사"가 나오고 누르면 `복사했습니다.`를 알린다. 복사가 막힌 브라우저에서도 주소를 골라 복사할 수 있다. "공유 끄기"도 있다.
- "삭제"는 한 번 더 눌러야 되고 목록으로 돌아간다.
- 로그인하지 않은 새 브라우저에서 공유 주소를 열면 지도와 일정이 보이고, 고치기 버튼과 만든 사람 이름이 없고, `○월 ○일에 저장한 코스입니다. 영업시간은 바뀌었을 수 있으니 가기 전에 한 번 더 확인하세요.`가 있다. 날짜는 한국 시각이다.
- 공유를 끈 주소와 없는 주소는 똑같이 `공유가 끝났거나 없는 코스입니다.`다.
- 공유 화면에 `noindex`가 있고, 제목은 `성수 하루코스`처럼 동네만 담는다.
- 지도를 불러오지 못해도 일정은 보인다. 390px에서 넘치지 않는다.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:int`, `npm run test:e2e` / Expected: 새 테스트만 FAIL
- [ ] **Step 3: 구현한다** — 화면은 저장된 `stops`를 그대로 그리고 다시 계산하지 않는다. `Referrer-Policy`는 기본값을 둔다. `no-referrer`로 바꾸면 카카오가 우리 주소를 확인하지 못해 지도가 안 뜬다.
- [ ] **Step 4: 통과를 확인하고 Commit** — 위 두 명령, `npm run test:unit`, lint, typecheck / Expected: PASS. `feat: Share a saved course by link`

### Task 5: 실제 로그인 확인과 마무리

**Files:**
- Create: `docs/stage3a-result.md`
- Modify: `README.md`, 설계서의 3단계 줄

- [ ] **Step 1: 실제 구글로 확인한다(로컬)** — 사용자가 아래 1~2번을 마친 뒤, 사용자가 직접 로그인한다. 고치기 → 로그인하고 저장 → 내 코스 → 공유 주소를 로그인하지 않은 창에서 열기 → 공유 끄기 → 탈퇴. DB에서 토큰, 사진, IP가 비었는지 개수로만 확인하고 값은 출력하지 않는다. AI 호출은 최대 5번.
- [ ] **Step 2: 휴대폰 폭에서 실제 카카오맵으로 화면을 보고 고친다.**
- [ ] **Step 3: 전체 검사** — unit, int, e2e, lint, typecheck, build / Expected: 모두 PASS. 새 검토자가 브랜치 전체를 검토한다.
- [ ] **Step 4: 결과와 README를 쓰고 Commit** — `docs: Record stage 3a result`
- [ ] **Step 5: 사용자 승인을 받아 push와 PR.** 합치기 **전에** 사용자가 아래 3~4번을 한다. 표를 더하기만 하므로 지금 운영 중인 코드는 영향이 없다.

## 사용자가 직접 하는 일

키는 화면에 출력하거나 파일에 기록하지 않는다. 자세한 클릭 순서는 그때 안내한다.

1. Google Cloud에서 프로젝트와 OAuth 클라이언트(웹)를 만든다. 결제 계정은 연결하지 않는다. **카드를 요구하면 멈추고 알린다.** 돌아올 주소는 `http://localhost:3000/api/auth/callback/google`과 `https://harucourse-one.vercel.app/api/auth/callback/google` 두 개다.
2. `.env.local`에 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`(새로 만든 긴 임의의 글)을 넣는다.
3. PowerShell 창에서 `npm run db:deploy`를 실행한다.
4. Vercel Production에 위 세 값과 `BETTER_AUTH_URL=https://harucourse-one.vercel.app`을 넣는다. `BETTER_AUTH_SECRET`은 로컬과 다른 값을 쓴다.
5. PR을 합치고 실제 사이트에서 로그인한다.
