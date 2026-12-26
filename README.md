# 하루코스

동네, 날짜, 시간, 취향을 고르면 서울 하루 코스를 지도와 일정으로 짜 주는 앱입니다. 서울 25개 구를 모두 담은 35개 동네(도심, 서북, 동북, 동부, 강남, 서남)를 고를 수 있습니다.

AI는 후보 번호와 순서, 머무는 시간, 이유만 고릅니다. 시각과 이동 시간, 그날 영업하는지는 코드가 계산하고, 갈 수 없는 곳은 뺍니다. 영업시간이나 쉬는 날을 모르면 무엇을 확인할지 적어 줍니다. AI를 쓸 수 없으면 미리 정한 예시 코스를 같은 검사를 거쳐 보여 줍니다.

일정을 내리면 지도가 지나는 장소를 따라갑니다. 이동 시간은 카카오맵의 실제 도보와 대중교통 길로 보여 주고, 길을 받지 못하면 어림값에 "약"을 붙입니다. 코스 날짜가 오늘이면 지금 있을 곳과 출발할 시각을 맨 위에 보여 줍니다.

화면은 지하철역 이름 표지판을 본떴습니다. 휴대폰은 아래쪽 메뉴로 오가고, PC는 조건 옆에 고른 동네의 예시 코스와 지도를 함께 보여 줍니다. 장소 정보가 다르면 그 자리에서 알릴 수 있습니다.

나온 코스는 고칠 수 있습니다. 순서를 바꾸거나 한 곳만 바꾸면 AI 없이 시각을 다시 계산하고, 마음에 드는 곳을 고정하면 나머지만 AI가 다시 짭니다. 고친 것은 마지막부터 차례로 되돌릴 수 있습니다. 꼭 갈 곳을 3곳까지 미리 넣으면 모두 들어간 코스를 짜고, 갈 수 없으면 이유를 알립니다.

구글로 로그인하면 코스를 저장하고, 로그인 없이 볼 수 있는 링크로 공유할 수 있습니다. 저장할 때 브라우저는 장소 번호와 머무는 시간만 보내고 나머지는 서버가 다시 계산합니다. 구글 토큰, 프로필 사진, IP는 저장하지 않습니다.

로그인한 사람은 가고 싶은 팝업을 지도에서 등록할 수 있습니다. 그날 하는 팝업만 등록한 사람의 코스에 들어가고, 링크는 공유한 코스에 나오지 않습니다.

정확도를 쟀습니다. AI는 첫 답 75번 중 8번, 다시 물은 답 31번 중 9번 규칙을 어겼고, 코드 검사를 거친 최종 코스 75개에서는 위반을 찾지 못했습니다. 두 시간 넘게 일찍 끝나는 코스가 75개 중 17개라, 남는 시간을 코드가 가까운 곳으로 채우게 고치고 다시 재니 AI가 짠 70개 중 0개였습니다. 동네를 3곳에서 12곳으로 넓힌 뒤 새 동네 9곳에서 다시 재니, AI가 짠 55개에서 위반을 찾지 못했습니다. 19곳으로 넓힌 뒤 새 동네 7곳과 상봉에서 잰 60개에서도, 이동 시간 계산을 실제 길에 맞춰 고친 뒤 19곳 모두에서 잰 57개에서도, 35곳으로 넓힌 뒤 새 동네 16곳에서 AI가 짠 111개에서도 찾지 못했습니다. 그 111개 중 27개에는 고른 취향이 하나 이상 빠져 있어, 빠진 취향의 장소를 코드가 넣게 했습니다. 저장해 둔 같은 AI 답으로 다시 짜니 1개로 줄었고, 넣지 못한 취향은 화면에서 알립니다. 꼭 갈 곳을 넣고 20번 재니 19번은 모두 들어간 코스가 나왔고, 1번은 이유를 알리고 멈췄습니다. 가게가 실제로 여는지는 재지 않았습니다.

- 기술: Next.js 16, TypeScript, PostgreSQL + Prisma 7, Gemini API, 카카오맵, Better Auth, Vitest, Playwright

- 설계: `docs/superpowers/specs/2026-12-22-harucourse-design.md`
- 측정 결과: `docs/stage1a-result.md`(영업시간), `docs/stage1b-result.md`(AI와 지도), `docs/stage2a-result.md`(고쳐 쓰기), `docs/stage3a-result.md`(로그인과 공유), `docs/stage3b-result.md`(팝업 등록), `docs/stage4-accuracy.md`(정확도), `docs/stage5-result.md`(긴 하루 채우기), `docs/stage6-result.md`(동네 넓히기), `docs/stage7a-result.md`(사진과 보내기), `docs/stage7b-result.md`(꼭 갈 곳), `docs/stage8a-result.md`(스크롤 코스 화면), `docs/stage8b-result.md`(실제 길찾기), `docs/stage8c-result.md`(그날 쓰는 화면), `docs/stage8d-result.md`(출시 점검), `docs/stage8e-result.md`(정보가 달라요), `docs/stage9-result.md`(새 화면)
- 장소 정보와 사진 출처: 한국관광공사 TourAPI

## 로컬 실행

Node 24와 Docker가 필요합니다.

1. `docker compose up -d --wait`
2. `.env.example`을 보고 `.env`(`DATABASE_URL`)와 `.env.local`(나머지)을 만듭니다. `GEMINI_API_KEY`가 없으면 예시 코스만 나오고, 카카오 JavaScript 키가 없으면 지도 없이 일정만, REST API 키가 없으면 이동 시간이 어림값으로 나옵니다. 구글 로그인 값 네 개 중 하나라도 없으면 로그인과 저장이 보이지 않습니다.
3. `npm install`
4. `npx prisma migrate deploy`
5. `npm run places:import` (TourAPI 하루 한도에 걸리면 다음 날 다시 실행하면 이어서 받습니다)
6. `npm run dev`

## 검사

`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:int`(DB 필요), `npm run build`, `npm run test:e2e`

## 배포

Vercel(함수 지역은 `vercel.json`의 싱가포르)과 Neon(같은 싱가포르)을 씁니다.

- 첫 빌드 전에 Vercel 환경 변수를 넣습니다. `NEXT_PUBLIC_KAKAO_MAP_KEY`는 빌드할 때 들어가므로 바꾸면 다시 배포해야 합니다.
- Vercel의 `DATABASE_URL`에는 Neon의 pooled 주소를, 마이그레이션에는 direct 주소를 씁니다.
- `.env.neon`에 `DATABASE_URL`(direct 주소)을 적고 `npm run places:publish`를 실행하면 표를 만들고 로컬의 장소를 옮깁니다.
- 표만 바뀌었으면 합치기 전에 `npm run db:deploy`를 실행합니다. 장소는 건드리지 않습니다.
- 구글 로그인은 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`(로컬과 다른 값), `BETTER_AUTH_URL`(실제 주소)을 Production에만 넣습니다. 구글 콘솔의 돌아올 주소는 `<실제 주소>/api/auth/callback/google`입니다.
- `KAKAO_REST_API_KEY`는 Production에만 넣습니다. 비즈월렛은 연결하지 않습니다.
- `TOUR_API_KEY`는 장소를 가져올 때만 쓰므로 Vercel에 넣지 않습니다.
