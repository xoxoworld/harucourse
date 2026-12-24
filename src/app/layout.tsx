import type { Metadata } from 'next'
import { Do_Hyeon, IBM_Plex_Sans_KR } from 'next/font/google'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { getAuth, getUser } from '../server/auth'
import { CONTACT_URL } from '../lib/site'
import { AccountMenu } from './account-menu'
import { HomeLink, MainMenu } from './main-menu'
import './globals.css'

// 한글 글꼴은 조각이 많아 미리 불러오지 않는다.
const sign = Do_Hyeon({ weight: '400', preload: false, variable: '--font-sign' })
const text = IBM_Plex_Sans_KR({ weight: ['400', '600'], preload: false, variable: '--font-text' })

export const metadata: Metadata = {
  title: '하루코스',
  description: '동네와 시간을 고르면 갈 수 있는 순서로 서울 하루 코스를 짜 줍니다',
  openGraph: { type: 'website', siteName: '하루코스', locale: 'ko_KR' },
}

async function Account() {
  const requestHeaders = await headers()
  if (!getAuth()) return null
  // DB가 멈춰도 코스 만들기는 되어야 한다.
  const user = await getUser(requestHeaders).catch((error) => {
    console.error('로그인 확인 실패:', error)
    return null
  })
  return <AccountMenu name={user?.name ?? null} />
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${sign.variable} ${text.variable}`}>
      <body>
        <header className="bar">
          <HomeLink className="logo">하루코스</HomeLink>
          {/* 주소를 읽어야 지금 화면을 표시할 수 있다. */}
          <Suspense><MainMenu /></Suspense>
          <nav className="account" aria-label="계정"><Suspense><Account /></Suspense></nav>
        </header>
        {children}
        <footer className="footer">
          <p>장소 정보: 한국관광공사 TourAPI</p>
          <p>이동 시간은 실제와 다를 수 있습니다. 가기 전에 영업시간을 한 번 더 확인하세요.</p>
          <p className="links"><Link href="/terms">이용약관</Link><Link href="/privacy">개인정보 안내</Link><a href={CONTACT_URL} target="_blank" rel="noopener">문의</a></p>
        </footer>
      </body>
    </html>
  )
}
