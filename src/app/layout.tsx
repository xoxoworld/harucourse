import type { Metadata } from 'next'
import { Do_Hyeon, IBM_Plex_Sans_KR } from 'next/font/google'
import './globals.css'

// 한글 글꼴은 조각이 많아 미리 불러오지 않는다.
const sign = Do_Hyeon({ weight: '400', preload: false, variable: '--font-sign' })
const text = IBM_Plex_Sans_KR({ weight: ['400', '600'], preload: false, variable: '--font-text' })

export const metadata: Metadata = {
  title: '하루코스',
  description: '동네와 시간을 고르면 갈 수 있는 순서로 서울 하루 코스를 짜 줍니다',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${sign.variable} ${text.variable}`}>
      <body>
        {children}
        <footer className="footer">
          <p>장소 정보: 한국관광공사 TourAPI</p>
          <p>이동 시간은 직선거리로 어림한 값입니다. 가기 전에 영업시간을 한 번 더 확인하세요.</p>
        </footer>
      </body>
    </html>
  )
}
