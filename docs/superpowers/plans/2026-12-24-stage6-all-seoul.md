# 6단계 서울 전체 구현 계획 (1차)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 권역과 동네를 고르게 하고, 도심 · 동부 9개 동네를 더해 12곳을 연다.

**Architecture:** `src/lib/areas.ts`가 동네마다 권역과 반경을 갖고, 가져오기 · 후보 찾기 · 팝업 · 화면이 모두 이것을 따른다. DB 구조는 그대로다. 서북 · 동북 · 강남 · 서남의 새 동네는 자료를 받은 뒤 이 파일과 예시 장소에 더하기만 한다.

**Spec:** `docs/superpowers/specs/2026-12-24-all-seoul-design.md`

## Global Constraints

- 추가 비용 0원, DB 구조 변경 없음. 기존 세 동네의 id와 좌표는 바꾸지 않는다.
- 쇼핑의 영업시간은 동네마다 가까운 40곳만 새로 받는다.
- 운영 DB 교체, push, 합치기는 사용자에게 물은 뒤에 한다.

## Review Focus

- 두 동네의 반경에 함께 들어가는 위치: 가까운 역으로 설명한다.
- 반경이 1km보다 넓은 동네의 가장자리 장소와 팝업: 후보에 들어간다.
- 기존에 받아 둔 40곳 밖 쇼핑의 정보가 바뀐 경우: 상세를 다시 받는다.
- 권역을 바꾼 뒤 동네를 고르지 않고 바로 만들기: 새 권역의 동네로 만든다.
- 장소가 3,000곳을 넘을 때 운영 DB로 옮기기: 끝까지 옮긴다.

## Task 1: 동네별 반경과 가져오기

- `areas.ts`: `AREAS`에 `region`, `radiusKm`. `REGIONS`(열린 권역, 화면 순서). `areaAt(point)`은 반경 안의 동네 중 가장 가까운 곳. `RADIUS_KM`은 없앤다.
- `tour-api.ts`: `list`가 그 동네의 반경을 쓴다.
- `candidates.ts`: 그 동네의 반경, 네모 안의 장소만 읽는다.
- `import-places.ts`: 상세를 받은 적 없는 쇼핑은 동네마다 가까운 40곳만 받는다.
- 테스트: 가까운 동네 고르기, 넓은 반경의 요청 값, 넓은 동네의 후보와 읽는 범위, 쇼핑 40곳 제한과 바뀐 쇼핑.

## Task 2: 화면과 문구

- `area-picker.tsx`: 권역 라디오와 동네 라디오. 조건 화면과 팝업 등록이 함께 쓴다. 권역을 바꾸면 그 권역의 첫 동네가 골라진다.
- 반경이 1.5km보다 넓으면 대중교통 안내. 팝업과 위치 설명의 "성수, 홍대, 종로", "1km" 문구를 바꾼다.
- AI의 이동 규칙 한 줄.
- 테스트: 권역을 바꿔 만들기, 키보드, 안내 문구, 390px에서 가로 넘침 없음.

## Task 3: 예시 코스

- `scripts/pick-samples.mts`: 새 동네마다 취향별 2곳씩 8곳을 고르고 요일 · 시간 · 취향을 바꿔 두 곳 이상 나오는지 검사한다. 결과를 `sample-places.ts`에 적는다.

## Task 4: 확인

- 새 동네 9곳을 실제 AI로 만들어 채점하고, 이동 시간의 비율을 잰다. 결과는 `docs/stage6-result.md`.
- 옮기기 스크립트를 로컬의 다른 DB로 시험한다.
- 단위 · 통합 · 브라우저 · typecheck · lint · build, 새 눈으로 전체 검토.
