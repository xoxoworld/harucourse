import type { Metadata, Viewport } from 'next'
import { Do_Hyeon, IBM_Plex_Sans_KR } from 'next/font/google'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { getAuth, getUser } from '../server/auth'
import { CONTACT_URL } from '../lib/site'
import { AccountMenu } from './account-menu'
import { HashLink, HomeLink, MainMenu } from './main-menu'
import './globals.css'

// 화면에 늘 나오는 글자는 작은 글꼴로 먼저 받는다(scripts/subset-fonts.mts). 없는 글자만 아래의 조각에서 받는다.
const signFirst = localFont({ src: './fonts/sign.woff2', weight: '400', preload: false, adjustFontFallback: false, variable: '--sign-first' })
const textFirst = localFont({ src: [{ path: './fonts/text-400.woff2', weight: '400' }, { path: './fonts/text-600.woff2', weight: '600' }], preload: false, adjustFontFallback: false, variable: '--text-first' })
// 어느 것도 미리 불러오지 않는다. 스타일보다 먼저 받으면 글이 늦게 보인다.
const sign = Do_Hyeon({ weight: '400', preload: false, variable: '--sign-rest' })
const text = IBM_Plex_Sans_KR({ weight: ['400', '600'], preload: false, variable: '--text-rest' })

export const metadata: Metadata = {
  title: '하루코스',
  description: '동네와 시간을 고르면 갈 수 있는 순서로 서울 하루 코스를 짜 줍니다',
  openGraph: { type: 'website', siteName: '하루코스', locale: 'ko_KR' },
}

/** 휴대폰의 위쪽 막대색. globals.css의 --board와 같다. */
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#10172a' }],
}

/**
 * 아이폰의 글자 크기 설정은 애플 글꼴의 크기로만 알 수 있다. 기본이 17px이라 그보다 키운 만큼만 옮긴다.
 * 줄이지 않는 것은 16px보다 작은 칸을 누르면 사파리가 화면을 확대하기 때문이고, 두 배에서 멈추는 것은 그 위로는 낱말이 끊기기 때문이다.
 */
const FOLLOW_TEXT_SIZE = `if (/iPhone/.test(navigator.userAgent)) {
  const root = document.documentElement, probe = root.appendChild(document.createElement('i'))
  probe.style.cssText = 'position: absolute; width: 1em; font-size: 17px; font: -apple-system-body'
  const follow = () => { root.style.fontSize = Math.min(2, Math.max(1, parseFloat(getComputedStyle(probe).fontSize) / 17)) * 100 + '%' }
  follow()
  new ResizeObserver(follow).observe(probe)
}`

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
    <html lang="ko" className={[signFirst, textFirst, sign, text].map(({ variable }) => variable).join(' ')} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: FOLLOW_TEXT_SIZE }} /></head>
      <body>
        <HashLink href="#content" className="skip">본문 바로가기</HashLink>
        <header className="bar">
          <HomeLink className="logo">하루코스</HomeLink>
          {/* 주소를 읽어야 지금 화면을 표시할 수 있다. */}
          <Suspense><MainMenu /></Suspense>
          <nav className="account" aria-label="계정"><Suspense><Account /></Suspense></nav>
        </header>
        <div id="content">{children}</div>
        <footer className="footer">
          <p>장소 정보: 한국관광공사 TourAPI</p>
          <p>이동 시간은 실제와 다를 수 있습니다. 가기 전에 영업시간을 한 번 더 확인하세요.</p>
          <p className="links"><Link href="/terms">이용약관</Link><Link href="/privacy">개인정보 안내</Link><a href={CONTACT_URL} target="_blank" rel="noopener">문의</a></p>
        </footer>
      </body>
    </html>
  )
}
