import type { MetadataRoute } from 'next'

/** 홈 화면에 추가하면 앱처럼 열린다. 그림은 icon.svg에서 만들었고, 어떤 모양으로 잘려도 가운데가 남는다. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '하루코스', short_name: '하루코스', lang: 'ko', id: '/', start_url: '/', display: 'standalone',
    description: '동네와 시간을 고르면 갈 수 있는 순서로 서울 하루 코스를 짜 줍니다',
    background_color: '#ffffff', theme_color: '#ffffff',
    icons: (['any', 'maskable'] as const).flatMap((purpose) => [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose }))),
  }
}
