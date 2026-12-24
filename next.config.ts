import type { NextConfig } from "next";

// NEXT_PUBLIC_ 값은 누구나 볼 수 있다. 서버 키가 이 자리에 들어가면 배포되기 전에 멈춘다.
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
if (kakaoKey && !/^[0-9a-f]{32}$/.test(kakaoKey)) {
  throw new Error("NEXT_PUBLIC_KAKAO_MAP_KEY가 카카오 JavaScript 키(32자) 모양이 아닙니다. 다른 키를 넣지 않았는지 확인하세요.");
}

// 화면을 미리 만들어 두므로 nonce를 쓸 수 없어 'unsafe-inline'을 남긴다. 대신 스크립트와 사진을 받아 올 곳을 정해 둔다.
// 카카오맵 SDK는 나머지 파일과 지도 조각을 kakaocdn.net(예전에는 daumcdn.net)에서 받는다. 개발 모드의 React는 eval을 쓴다.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' dapi.kakao.com *.kakaocdn.net *.daumcdn.net${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: *.kakaocdn.net *.daumcdn.net tong.visitkorea.or.kr",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // 카카오 지도 키는 사이트 주소로 확인하므로 주소의 앞부분은 보낸다.
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "geolocation=(), camera=(), microphone=()" },
      ],
    },
  ],
  cacheComponents: true,
  // 개발할 때 왼쪽 아래에 뜨는 표시가 메뉴의 "만들기"를 가린다.
  devIndicators: false,
  partialPrefetching: true,
};

export default nextConfig;
