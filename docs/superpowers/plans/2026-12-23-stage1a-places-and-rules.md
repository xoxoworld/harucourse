# 1단계 A: 장소 저장과 일정 규칙 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 세 동네의 장소를 DB에 저장하고, 고른 장소와 순서가 실제로 갈 수 있는 일정인지 코드로 검사한다.

**Architecture:** Next.js 앱 하나 안에 순수 규칙(`src/lib`)과 바깥 연결(`src/server`)을 나눈다. 영업시간은 원문 그대로 저장하고, 방문일을 넣어 그때 해석한다. AI, 화면, 사용량 한도, 배포는 다음 계획(1단계 B)이다.

**Tech Stack:** Node 24, TypeScript, Next.js 16(App Router), PostgreSQL 17, Prisma 7(`prisma-client` 생성기 + `@prisma/adapter-pg`), Zod 4, Vitest 4

**Spec:** `docs/superpowers/specs/2026-12-22-harucourse-design.md`

## Global Constraints

- 카드 등록과 추가 비용 없음.
- 키가 든 요청 주소와 키 값을 출력하거나 기록하지 않는다. `.env*`는 커밋하지 않는다(`.env.example`만 예외, 값은 비운다).
- 영업시간을 읽지 못하면 추측하지 않는다. 결과는 `null`(= "영업시간 미확인")이다.
- TourAPI 호출은 `src/server/tour-api.ts`에만 둔다. 테스트는 실제 TourAPI를 부르지 않는다.
- 시각은 서울 현지 시각의 "0시부터 지난 분"으로 다룬다. 자정을 넘으면 1440보다 크다.
- 브랜치 `stage1a-places-and-rules`에서 작업한다.

## Review Focus

- 형식이 처음 보는 영업시간 → 일부만 읽고 "영업 중"이라 하지 않고 `null`. (Task 2)
- 준비시간이나 마지막 주문 뒤에 도착 → 영업 중으로 보지 않는다. (Task 2, 3)
- 설 · 추석 당일 방문 → "설·추석 휴무"인 곳은 쉬는 날. (Task 2)
- 가져오기가 한도 초과로 중간에 멈춤 → 받은 것은 남고, 다시 실행하면 이어서 받는다. (Task 4)
- TourAPI 목록에서 사라진 곳 → 후보에서 빠진다. 단, 목록을 끝까지 받았을 때만. (Task 4)

---

### Task 1: 앱 뼈대와 장소 테이블

**Files:**
- Create: Next.js 앱(`package.json`, `tsconfig.json`, `src/app/*`), `docker-compose.yml`, `.env.example`, `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/*`, `vitest.config.ts`, `src/server/db.ts`
- Modify: `.gitignore` (`!.env.example`, `.next/`, `src/generated/`, `.superpowers/`)
- Test: `test/db.int.test.ts`

**Interfaces:**
- Produces: `db: PrismaClient` (`src/server/db.ts`), 모델 `Place`

- [ ] **Step 1: 뼈대를 만든다**

폴더가 비어 있지 않으므로 `create-next-app`은 임시 폴더에서 돌리고(TypeScript, ESLint, App Router, `src/`, Tailwind 없음) 결과를 옮긴다. `docs/`, `scripts/`, `.env.local`은 건드리지 않는다. 스크립트: `dev`, `build`, `lint`, `typecheck`(`next typegen && tsc --noEmit`), `test:unit`, `test:int`, `places:import`, `postinstall`(`prisma generate`).

`docker-compose.yml`: `postgres:17-alpine`, 포트 `5433:5432`(sitequote가 5432를 쓴다), DB `harucourse`와 `harucourse_test`. `.env.example`: `DATABASE_URL`, `TOUR_API_KEY`.

- [ ] **Step 2: 실패하는 통합 테스트를 쓴다**

```ts
test('같은 contentId로 두 번 저장하면 한 줄이다', async () => {
  const place = { contentId: '1', typeId: 39, title: '가게', address: '서울', lat: 37.5, lng: 127, categoryCode: 'FD010100', modifiedTime: '20261214104245', lastSeenAt: new Date() }
  await db.place.upsert({ where: { contentId: '1' }, create: place, update: place })
  await db.place.upsert({ where: { contentId: '1' }, create: place, update: { ...place, title: '새 이름' } })
  expect(await db.place.findMany()).toMatchObject([{ title: '새 이름', hoursText: null }])
})
```

통합 테스트는 이름이 `_test`로 끝나는 DB가 아니면 시작하지 않는다.

- [ ] **Step 3: 실패를 확인한다** — Run: `npm run test:int` / Expected: FAIL, `Place` 없음

- [ ] **Step 4: `Place` 모델과 마이그레이션을 만든다**

`contentId` String PK, `typeId` Int, `title`, `address`, `lat` Float, `lng` Float, `categoryCode`, `imageUrl` String?, `imageLicense` String?(`Type1` · `Type3`만 저장, 그 외에는 사진도 저장하지 않음), `hoursText` String?, `restText` String?, `modifiedTime` String, `detailModifiedTime` String?(상세를 받은 시점의 `modifiedTime`), `lastSeenAt` DateTime, `gone` Boolean 기본 false. 인덱스 `(lat, lng)`.

- [ ] **Step 5: 통과와 빌드를 확인한다** — Run: `npm run test:int`, `npm run typecheck`, `npm run build` / Expected: 모두 종료 코드 0

- [ ] **Step 6: Commit** — `chore: Scaffold app and place table`

### Task 2: 영업시간 읽기

**Files:**
- Create: `src/lib/hours.ts`, `src/lib/holidays.ts`
- Test: `src/lib/hours.test.ts`

**Interfaces:**
- Produces:
  - `type Session = { start: number; end: number; lastEntry: number }`
  - `type DayHours = { sessions: Session[]; restKnown: boolean }` — `sessions: []`는 쉬는 날
  - `hoursOn(hoursText: string | null, restText: string | null, date: string): DayHours | null` — `date`는 `YYYY-MM-DD`, `null`은 미확인
  - `HOLIDAYS: Record<string, '설날' | '추석' | '공휴일'>`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

모두 0단계에서 받은 실제 형식이다. `t(h, m = 0) = h * 60 + m`. 2027-01-04는 월요일이다.

```ts
const on = (hours: string, date = '2027-01-04', rest = '연중무휴') => hoursOn(hours, rest, date)
const one = (start: number, end: number, lastEntry = end) => ({ sessions: [{ start, end, lastEntry }], restKnown: true })

test.each([
  ['11:00~21:30', one(t(11), t(21, 30))],
  ['10:00 - 05:00', one(t(10), t(29))],
  ['매일 11:00~익일 02:00', one(t(11), t(26))],
  ['16:00~23:00 (마지막 주문 21:30)', one(t(16), t(23), t(21, 30))],
  ['10:00~18:00 (입장 마감 17:00)', one(t(10), t(18), t(17))],
  ['24시간', one(0, t(24))],
  ['상시 개방', one(0, t(24))],
])('%s', (text, expected) => expect(on(text)).toEqual(expected))

test('준비시간이 하루를 둘로 나누고, 마지막 주문은 자기 구간에 붙는다', () => {
  expect(on('- 12:00~22:00- 준비시간 15:30~17:00- 마지막 주문 14:30, 21:00')?.sessions).toEqual([
    { start: t(12), end: t(15, 30), lastEntry: t(14, 30) },
    { start: t(17), end: t(22), lastEntry: t(21) },
  ])
})

test('요일별 시간', () => {
  const text = '- 월요일~목요일 11:30~21:30- 금요일~일요일 10:00~21:30'
  expect(on(text, '2027-01-04')?.sessions[0].start).toBe(t(11, 30))
  expect(on(text, '2027-01-10')?.sessions[0].start).toBe(t(10))
  expect(on('화~목요일 17:00~24:00, 금•토요일 17:00~01:00, 일요일 15:00~23:00', '2027-01-09')?.sessions[0].end).toBe(t(25))
  expect(on('- 일요일~목요일 08:30~06:00- 금요일~토요일 상시 영업', '2027-01-08')?.sessions[0]).toMatchObject({ start: 0, end: t(24) })
})

test('안 적힌 요일은 쉬는 날', () => {
  expect(on('화 ~ 토 12:00 - 18:00', '2027-01-04')?.sessions).toEqual([])
})

test('계절별 시간은 방문한 달로 고른다', () => {
  const text = '- 하절기(3월~10월) 09:00~18:00- 동절기(11월~2월) 09:00~17:00'
  expect(on(text, '2027-01-04')?.sessions[0].end).toBe(t(17))
  expect(on(text, '2027-07-05')?.sessions[0].end).toBe(t(18))
})

test('쉬는 날', () => {
  expect(on('11:00~21:00', '2027-01-10', '매주 일요일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-01-04', '매주 일요일, 월요일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-02-07', '1월 1일 / 설·추석 연휴')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-09-15', '매주 월요일 / 설·추석 당일')?.sessions).toEqual([])
  expect(on('11:00~21:00', '2027-01-05', '매주 월요일 / 설·추석 당일')?.sessions).toHaveLength(1)
})

test('휴무일이 비어 있으면 시간은 쓰되 모른다고 표시한다', () => {
  expect(on('11:00~21:00', '2027-01-04', '')).toMatchObject({ restKnown: false })
})

test.each([
  '점포 별로 상이함', '※ 전시마다 상이하므로 전화문의 요망', '',
  '[커피, 음료, 와인] 09:30~02:00[베이커리] 12:00~02:00',
  '10:00~18:00 ※ 토요일 09:00~16:00 (특별전 기간에만 운영)',
  '[공연시간]- 월요일~금요일 17:00- 토요일 14:00 / 17:00- 일요일 14:00',
  '- 하절기 11:00~18:00- 동절기 11:00~17:00',
  '09:00~18:00※ 공연 여부에 따라 운영시간 상이',
])('미확인: %s', (text) => expect(on(text)).toBeNull())

test('읽지 못한 휴무일도 미확인', () => {
  expect(on('11:00~21:00', '2027-01-04', '점포별로 상이함')).toBeNull()
})
```

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit` / Expected: FAIL, `hours` 없음

- [ ] **Step 3: `holidays.ts`를 만든다**

2026-12-25와 2027년 관공서 공휴일. 설날 02-06 ~ 02-09, 추석 09-14 ~ 09-16, 그 외 01-01, 03-01, 05-01, 05-03, 05-05, 05-13, 06-06, 07-17, 07-19, 08-15, 08-16, 10-03, 10-04, 10-09, 10-11, 12-25, 12-27. 대체공휴일은 연휴 기간에서 계산한 날짜이므로 [우주항공청 월력요항](https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=431)과 대조하고 출처를 주석 한 줄로 남긴다. 당일은 설날 02-07, 추석 09-15.

- [ ] **Step 4: `hoursOn`을 구현한다**

아는 조각(시간 범위, 요일 · 평일 · 주말 · 공휴일, 월 범위, 준비 · 휴게 · 브레이크, 마지막 주문 · 라스트오더 · 입장 마감 · 마지막 입장)을 차례로 읽어 지우고, **남은 글자가 있으면 `null`**이다. 남아도 되는 ※ 문구는 "재료 소진 시 조기 마감", "전화 문의", "홈페이지 참조"뿐이다. 공휴일에는 "공휴일" 시간이 있으면 그것을, 없으면 그 요일 시간을 쓴다. 목록에 없는 해의 날짜인데 휴무일에 명절이나 공휴일이 나오면 `null`이다.

- [ ] **Step 5: 통과를 확인한다** — Run: `npm run test:unit` / Expected: PASS

- [ ] **Step 6: Commit** — `feat: Read opening hours for a visit date`

### Task 3: 일정 만들기와 검사

**Files:**
- Create: `src/lib/travel.ts`, `src/lib/course.ts`
- Test: `src/lib/travel.test.ts`, `src/lib/course.test.ts`

**Interfaces:**
- Consumes: `hoursOn`
- Produces:
  - `travelBetween(a: Point, b: Point): { mode: 'walk' | 'transit'; minutes: number }`, `type Point = { lat: number; lng: number }`
  - `type CoursePlace = Point & { id: string; title: string; hoursText: string | null; restText: string | null }`
  - `type Pick = { placeId: string; stayMinutes: number }`
  - `type Stop = { placeId: string; start: number; end: number; hours: 'open' | 'unknown'; restKnown: boolean; travel: { mode; minutes } | null }`
  - `type Problem = { placeId: string; reason: 'not-candidate' | 'duplicate' | 'bad-stay' | 'closed' | 'too-late' }`
  - `buildCourse(input: { date: string; start: number; end: number; places: CoursePlace[] }, picks: Pick[]): { stops: Stop[]; problems: Problem[] }`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

| 테스트 | 입력 | 기대 |
|---|---|---|
| 걷기 | 직선 600m | `walk`, 12분 |
| 먼 거리 | 직선 5km | `transit`, 30분 |
| 이어 붙이기 | 12:00 시작, 60분 머묾, 도보 12분 | 두 번째 시작 13:12 |
| 문 열기 전 도착 | 30분 뒤 염 | 여는 시각에 시작 |
| 문 열기 전 도착 | 31분 뒤 염 | `closed` |
| 준비시간에 걸침 | 14:40 도착, 60분, 준비 15:00 | 준비 끝까지 30분 넘게 남음 → `closed` |
| 마지막 주문 뒤 도착 | 21:40 도착, 마지막 21:30 | `closed` |
| 영업시간 미확인 | `hoursText: null` | 넣고 `hours: 'unknown'` |
| 끝 시각 초과 | 19:00 끝, 19:01에 마침 | `too-late` |
| 후보에 없는 번호 | `placeId: 'x'` | `not-candidate` |
| 같은 곳 두 번 | | 두 번째가 `duplicate` |
| 머무는 시간 | 14분, 181분, 30.5분 | `bad-stay` |
| 문제가 있는 곳 다음 | 가운데가 `closed` | 앞의 정상 장소에서 바로 이동한 것으로 계산 |

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit` / Expected: FAIL

- [ ] **Step 3: 구현한다**

이동: 직선거리(하버사인) × 1.3을 분당 67m로 나눠 올림. 30분을 넘으면 `transit`이고 `15 + 직선 km × 3`을 올림한다. 기다림은 30분까지. 머무는 시간은 15~180분의 정수.

- [ ] **Step 4: 통과를 확인한다** — Run: `npm run test:unit` / Expected: PASS

- [ ] **Step 5: Commit** — `feat: Build and check a day course`

### Task 4: TourAPI에서 가져오기

**Files:**
- Create: `src/server/tour-api.ts`, `src/server/import-places.ts`, `src/lib/areas.ts`, `src/lib/place-filter.ts`, `scripts/import-places.ts`
- Test: `src/server/tour-api.test.ts`, `src/lib/place-filter.test.ts`, `test/import-places.int.test.ts`

`scripts/check-places.mjs`는 0단계 기록으로 그대로 둔다. 응답 해석과 키 가리기는 그 코드를 옮겨 쓴다.

**Interfaces:**
- Consumes: `db`
- Produces:
  - `AREAS: { id: 'seongsu' | 'hongdae' | 'jongno'; name: string; lat: number; lng: number }[]` (0단계 좌표)
  - `isCoursePlace(typeId: number, title: string): boolean`, `dedupe<T extends { title: string; lat: number; lng: number }>(places: T[]): T[]`
  - `type TourApi = { list(area, typeId): Promise<ListedPlace[]>; detail(contentId, typeId): Promise<{ hoursText: string; restText: string }> }`
  - `importPlaces(api: TourApi, options: { maxDetails: number }): Promise<{ listed: number; details: number; remaining: number }>`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

- `list`는 `totalCount` 197이면 2쪽까지 받아 197곳을 준다. 받은 수가 `totalCount`와 다르면 오류다.
- `detail`은 분류별 필드를 읽는다: 39 `opentimefood`/`restdatefood`, 38 `opentime`/`restdateshopping`, 14 `usetimeculture`/`restdateculture`, 12 `usetime`/`restdate`. `<br>`은 줄바꿈이 된다.
- 오류 메시지에 키가 일부라도 남지 않는다(0단계의 길이별 테스트를 옮긴다).
- `isCoursePlace`: 쇼핑의 `홍익약국`, `종로귀금속거리` 중 앞은 `false`, 뒤는 `true`. `아이리스피부과의원 성수`, `CU 홍대동교로점`, `GS25 을지로3가점`, `세븐일레븐 동교다온점`, `오렌즈 종로점`, `으뜸50안경 종로점`은 `false`. `올리브영N 성수`, `아더 성수 스페이스`는 `true`. 음식점은 거르지 않는다.
- `dedupe`: `쌈지길`과 `쌈지길[면세점(TAX REFUND SHOP)]`이 100m 안이면 하나. 이름이 같아도 100m 밖이면 둘.
- 가져오기(가짜 `TourApi`, 실제 DB): 두 번 실행해도 줄 수가 같고, `modifiedTime`이 같으면 상세를 다시 부르지 않는다. `maxDetails`에 닿으면 `remaining`이 남고 다음 실행이 이어받는다. 상세 호출이 도중에 오류를 내면 그 전에 받은 상세는 DB에 남는다. 목록에서 사라진 곳은 `gone: true`, 목록 호출이 하나라도 실패하면 아무것도 `gone`이 되지 않는다. 다시 나타나면 `gone: false`.

- [ ] **Step 2: 실패를 확인한다** — Run: `npm run test:unit`, `npm run test:int` / Expected: FAIL

- [ ] **Step 3: 구현한다**

목록 12개를 모두 받은 뒤에 저장한다. 걸러진 곳은 저장하지 않는다. 상세는 4개씩 동시에 받는다. 응답은 Zod로 확인한다. `scripts/import-places.ts`는 `maxDetails: 600`으로 부르고 받은 수와 남은 수만 출력한다.

- [ ] **Step 4: 통과를 확인한다** — Run: `npm run test:unit`, `npm run test:int` / Expected: PASS

- [ ] **Step 5: Commit** — `feat: Import places from TourAPI`

### Task 5: 실제 데이터로 확인

**Files:**
- Create: `docs/stage1a-result.md`, `README.md`(로컬 실행 방법)

- [ ] **Step 1: 실제로 가져온다** — Run: `npm run places:import` / Expected: 종료 코드 0. `remaining`이 0이 아니면 한 번 더 실행하고, 한도 오류면 다음 날 이어서 한다.

- [ ] **Step 2: 영업시간을 얼마나 읽는지 잰다**

2027-01-04(월)부터 7일 동안 분류별로 `hoursOn`이 `null`이 아닌 비율과, `null`인 원문을 많이 나온 순서로 뽑는다. **음식점과 쇼핑이 각각 80% 이상이면 통과.** 모자라면 가장 많이 나온 형식을 테스트로 추가하고 고친다. 읽은 것 중 20곳을 원문과 눈으로 맞춰 보고, 틀린 것이 하나라도 있으면 그 형식을 테스트로 추가해 고친다.

- [ ] **Step 3: 손으로 고른 코스를 검사한다**

동네마다 음식점 · 카페 · 쇼핑 · 문화시설을 한 곳씩 골라 토요일 12:00~19:00으로 `buildCourse`에 넣고, 나온 시각을 `docs/stage1a-result.md`에 적는다.

- [ ] **Step 4: 전체 확인과 Commit** — Run: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:int`, `npm run build` / Expected: 모두 종료 코드 0. `docs: Record stage 1a result`

## 이 계획에 없는 것 (1단계 B)

조건 입력, Gemini 호출과 다시 묻기, 카카오맵 화면, 출처 표시, 사용량 한도와 예시 코스, Neon과 Vercel 배포. 고정(2단계)과 팝업 기간 검사(2단계)도 여기서 만들지 않는다.
