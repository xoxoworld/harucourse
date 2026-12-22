import type { NextConfig } from "next";

// NEXT_PUBLIC_ 값은 누구나 볼 수 있다. 서버 키가 이 자리에 들어가면 배포되기 전에 멈춘다.
const kakaoKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
if (kakaoKey && !/^[0-9a-f]{32}$/.test(kakaoKey)) {
  throw new Error("NEXT_PUBLIC_KAKAO_MAP_KEY가 카카오 JavaScript 키(32자) 모양이 아닙니다. 다른 키를 넣지 않았는지 확인하세요.");
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
