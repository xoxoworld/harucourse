# 하루코스

서울에서 쇼핑, 맛집, 문화시설을 하루에 묶어 다니는 코스를 짜는 앱입니다. 만드는 중입니다.

- 설계: `docs/superpowers/specs/2026-12-22-harucourse-design.md`
- 장소 정보 출처: 한국관광공사 TourAPI

## 로컬 실행

Node 24와 Docker가 필요합니다.

1. `docker compose up -d --wait`
2. `.env.example`을 보고 `.env`(`DATABASE_URL`)와 `.env.local`(`TOUR_API_KEY`)을 만듭니다.
3. `npm install`
4. `npx prisma migrate deploy`
5. `npm run places:import` (TourAPI 하루 한도에 걸리면 다음 날 다시 실행하면 이어서 받습니다)
6. `npm run dev`

## 검사

`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:int`(DB 필요), `npm run build`
