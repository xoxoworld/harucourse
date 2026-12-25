'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ComponentProps, ReactNode } from 'react'
import { HOME_AGAIN } from '../lib/go-home'

const MENU = [
  { href: '/', name: '만들기', icon: <><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="6" r="2.5" /><path d="M7.5 18H16a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-5h7.5" /></> },
  { href: '/courses', name: '내 코스', icon: <path d="M6 3h12v18l-6-4.5L6 21z" /> },
  { href: '/popups', name: '내 팝업', icon: <path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5" /> },
]

export function HomeLink({ className, children, ...rest }: { className?: string; children: ReactNode; 'aria-current'?: 'page' }) {
  // 새 탭으로 열 때는 onNavigate가 불리지 않아 보던 코스가 남는다.
  return <Link href="/" className={className} {...rest} onNavigate={() => { if (location.pathname === '/') window.dispatchEvent(new Event(HOME_AGAIN)) }}>{children}</Link>
}

/** 같은 화면 안으로 가는 링크. 이때 브라우저가 만드는 방문 기록에는 Next의 상태가 없어, 다른 화면에서 그리로 돌아오면 주소만 바뀐다. 누르기 전의 상태를 옮겨 적는다. */
export function HashLink(props: ComponentProps<'a'>) {
  return <a {...props} onClick={() => {
    const { state } = window.history
    window.addEventListener('popstate', () => { if (!window.history.state) window.history.replaceState(state, '') }, { once: true })
  }} />
}

/** 휴대폰에서는 화면 아래에 붙고, 넓은 화면에서는 로고 옆에 놓인다. */
export function MainMenu() {
  const pathname = usePathname()
  return (
    <nav className="menu" aria-label="메뉴">
      {MENU.map(({ href, name, icon }) => {
        const here = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
        const inside = <><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>{name}</>
        const current = here ? 'page' : undefined
        return href === '/' ? <HomeLink key={href} aria-current={current}>{inside}</HomeLink> : <Link key={href} href={href} aria-current={current}>{inside}</Link>
      })}
    </nav>
  )
}
