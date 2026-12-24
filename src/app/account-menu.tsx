'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { authClient } from '../lib/auth-client'
import { useGoogleSignIn } from './use-google-sign-in'

export function AccountMenu({ name }: { name: string | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const [said, setSaid] = useState('')
  const signIn = useGoogleSignIn(setSaid)
  const ask = useRef<HTMLDivElement>(null)

  // 로그인하지 못하고 돌아오면 주소에 error가 붙는다. login도 있으면 코스 화면이 알린다.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (!query.has('error') || query.has('login')) return
    window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소는 화면이 뜬 뒤에만 읽을 수 있다
    setSaid('로그인하지 못했습니다. 다시 하려면 버튼을 눌러 주세요.')
  }, [])

  async function signOut() {
    const { error } = await authClient.signOut()
    if (error) setSaid('로그아웃하지 못했습니다. 다시 눌러 주세요.')
    else router.refresh()
  }

  return (
    <>
      {name === null ? (
        <>
          <button type="button" popoverTarget="sign-in">로그인</button>
          {/* popover는 화면이 준비되기 전에도 열린다. */}
          <div ref={ask} id="sign-in" popover="auto" role="dialog" aria-label="로그인" className="ask" tabIndex={-1} onToggle={(event) => { if (event.newState === 'open') event.currentTarget.focus() }}>
            <p>만 14세 이상만 로그인할 수 있습니다. 로그인하면 <Link href="/terms" onClick={() => ask.current?.hidePopover()}>이용약관</Link>에 동의한 것으로 봅니다.</p>
            <button type="button" className="make" onClick={() => { ask.current?.hidePopover(); signIn(pathname) }}>구글로 로그인</button>
            <button type="button" className="back" popoverTarget="sign-in" popoverTargetAction="hide">닫기</button>
          </div>
        </>
      ) : (
        <>
          <span className="name">{name}</span>
          <button type="button" onClick={signOut}>로그아웃</button>
        </>
      )}
      <p className="account-said" role="status">{said}</p>
    </>
  )
}
