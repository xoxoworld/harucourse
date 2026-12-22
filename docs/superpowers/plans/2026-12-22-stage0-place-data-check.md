# 0단계: 장소 데이터 확인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 성수 · 홍대 · 종로에서 TourAPI만으로 하루 코스를 짤 만큼 장소와 영업시간이 있는지 숫자로 확인한다.

**Architecture:** 의존성 없는 Node 스크립트 하나가 동네별로 장소 목록과 영업시간을 읽어 표를 만든다. 응답 해석과 판정은 순수 함수로 두고 테스트한다. 앱 코드가 아니며, 1단계에서 지워도 된다.

**Tech Stack:** Node 24 (내장 `fetch`, `node:test`, `--env-file`)

**Spec:** `docs/superpowers/specs/2026-12-22-harucourse-design.md`

## Global Constraints

- 카드 등록과 추가 비용 없음. 패키지 설치 없음.
- 키는 사용자가 직접 `.env.local`의 `TOUR_API_KEY`에 넣는다. 키와 키가 든 요청 주소를 출력하거나 기록하지 않는다.
- 한 번 실행에 `detailIntro2` 호출은 360건 이하 (3동네 × 4분류 × 30곳).

## 판정 기준

반경 1km 안에서 다음을 모두 만족하면 그 동네는 통과다.

- 음식점(39) 10곳 이상
- 쇼핑(38) + 문화시설(14) + 관광지(12) 10곳 이상
- 확인한 장소 중 영업시간이 채워진 비율 50% 이상

**세 동네 중 2곳 이상 통과하면 A, 아니면 B(직접 등록 추가).** 숫자는 이 계획에서 정한 출발점이다. 통과해도 이름 목록을 사용자가 보고 "가고 싶은 곳이 없다"고 하면 B로 간다.

## Review Focus

- 결과가 0건이면 `items`가 빈 문자열로 온다 → 오류가 아니라 0곳.
- 결과가 1건이면 `item`이 배열이 아닐 수 있다 → 1곳.
- 키 오류는 JSON이 아닌 응답으로 올 수 있다 → 0곳으로 세지 말고 이유를 보이며 멈춘다.
- 영업시간이 공백이나 `<br>`만 있다 → 비어 있는 것으로 센다.
- 한도 초과가 도중에 난다 → 일부 결과로 판정하지 않고 멈춘다.

---

### Task 1: 확인 스크립트

**Files:**
- Create: `.gitignore` (`.env*`, `node_modules/`)
- Create: `scripts/check-places.mjs`
- Test: `scripts/check-places.test.mjs`

**Interfaces:**
- Produces:
  - `parseItems(text: string): { total: number, items: object[] }` — 정상 `resultCode`(`"0000"`)가 아니거나 JSON이 아니면 `Error`
  - `hasHours(typeId: number, intro: object): boolean`
  - `judge(area: { food: number, others: number, checked: number, withHours: number }): boolean`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```js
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
```

- [ ] **Step 2: 실패를 확인한다**

Run: `node --test scripts/check-places.test.mjs`
Expected: FAIL, `check-places.mjs`를 찾을 수 없음

- [ ] **Step 3: `scripts/check-places.mjs`를 만든다**

위 세 함수와, 직접 실행했을 때만 도는 본문. 본문이 정하는 값:

- 주소 `https://apis.data.go.kr/B551011/KorService2/`, 공통 값 `serviceKey`(`URLSearchParams`로 인코딩), `MobileOS=ETC`, `MobileApp=harucourse`, `_type=json`
- `locationBasedList2`: `radius=1000`, `numOfRows=100`, `contentTypeId`는 12 · 14 · 38 · 39를 각각 호출. 장소 수는 `total`
- 중심 좌표(`mapY`, `mapX`): 성수 37.5446, 127.0557 / 홍대 37.5568, 126.9237 / 종로 37.5716, 126.9919
- `detailIntro2`: 분류마다 앞의 30곳, `contentId`와 `contentTypeId`를 넘기고 한 건씩 차례로 호출. 상세 결과가 0건이면 영업시간 없음으로 센다.
- `fetch`에 10초 제한. HTTP 오류나 `parseItems` 오류는 요청 주소 없이 이유만 출력하고 종료 코드 1. 파일은 쓰지 않는다.
- `TOUR_API_KEY`가 없으면 `.env.local에 TOUR_API_KEY를 넣어 주세요`를 출력하고 종료 코드 1
- 모두 성공했을 때만 `docs/stage0-place-data.md`에 쓴다: 실행 날짜, 출처(한국관광공사 TourAPI), 동네별 분류별 장소 수, 영업시간 비율, 통과 여부, 장소 이름과 영업시간 원문 목록

- [ ] **Step 4: 통과를 확인한다**

Run: `node --test scripts/check-places.test.mjs`
Expected: PASS, 4 tests

- [ ] **Step 5: 키가 없을 때를 확인한다**

Run: `node scripts/check-places.mjs`
Expected: 위 안내 문장, 종료 코드 1, `docs/stage0-place-data.md` 없음

- [ ] **Step 6: Commit**

```bash
git add .gitignore scripts
git commit -m "chore: Add place data check script"
```

### Task 2: 실제 데이터로 판정

**Files:**
- Create: `docs/stage0-place-data.md` (스크립트가 만든다)
- Modify: `docs/superpowers/specs/2026-12-22-harucourse-design.md` ("접근 방법"의 마지막 문장을 결과로 바꾼다)

**Interfaces:**
- Consumes: Task 1의 `scripts/check-places.mjs`

- [ ] **Step 1: 사용자가 키를 발급받는다 (사용자만 할 수 있음)**

1. https://www.data.go.kr/data/15101578/openapi.do 에서 로그인하고 [활용신청]을 누른다.
2. 활용 목적은 개인 프로젝트로 적고 신청한다.
3. 마이페이지에서 인증키를 복사한다. 두 가지가 보이면 **Decoding** 키를 쓴다.
4. `harucourse` 폴더에 `.env.local` 파일을 만들고 `TOUR_API_KEY=복사한 키` 한 줄을 넣는다. 키는 채팅에 붙이지 않는다.

- [ ] **Step 2: 실행한다**

Run: `node --env-file=.env.local scripts/check-places.mjs`
Expected: 종료 코드 0, `docs/stage0-place-data.md` 생성. 키 등록 오류가 나면 발급 직후 반영이 늦은 것일 수 있으므로 나중에 다시 실행한다.

- [ ] **Step 3: 필드 이름을 의심해 본다**

한 분류의 영업시간 비율이 0%면 그 분류의 `detailIntro2` 응답 필드 이름을 직접 보고, 이름이 다르면 `hasHours`와 테스트를 고쳐 다시 실행한다. 쇼핑의 `opentime`은 공식 문서로 확인하지 못했다.

- [ ] **Step 4: 사용자가 이름 목록을 보고 A 또는 B를 정한다**

- [ ] **Step 5: 설계서에 결과를 적고 Commit**

```bash
git status --short   # .env.local이 보이면 멈춘다
git add docs scripts
git commit -m "docs: Record stage 0 place data result"
```
