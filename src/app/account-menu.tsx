'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { authClient } from '../lib/auth-client'
import { useGoogleSignIn } from './use-google-sign-in'

/** 화면이 준비되기 전에는 브라우저가 스스로 여닫는다. React의 타입에는 아직 없는 속성이다. */
const byBrowser = (command: 'show-modal' | 'close') => ({ command, commandfor: 'sign-in' })

export function AccountMenu({ name }: { name: string | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const [said, setSaid] = useState('')
  const signIn = useGoogleSignIn(setSaid)
  const ask = useRef<HTMLDialogElement>(null)

  // 로그인하지 못하고 돌아오면 주소에 error가 붙는다. login도 있으면 코스 화면이 알린다.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (!query.has('error') || query.has('login')) return
    window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소는 화면이 뜬 뒤에만 읽을 수 있다
    setSaid('로그인하지 못했습니다. 다시 하려면 버튼을 눌러 주세요.')
  }, [])

  // 창을 연 채 뒤로 가면 앞 화면이 창 뒤에 막힌다.
  useEffect(() => {
    const close = () => ask.current?.close()
    window.addEventListener('popstate', close)
    return () => window.removeEventListener('popstate', close)
  }, [])

  function open() {
    ask.current!.showModal()
    // 그냥 두면 글 속의 링크로 가서 앞의 글을 읽어 주지 않는다.
    ask.current!.focus()
  }

  async function signOut() {
    const { error } = await authClient.signOut()
    if (error) setSaid('로그아웃하지 못했습니다. 다시 눌러 주세요.')
    else router.refresh()
  }

  return (
    <>
      {name === null ? (
        <>
          <button type="button" {...byBrowser('show-modal')} onClick={open}>로그인</button>
          <dialog ref={ask} id="sign-in" closedby="any" aria-label="로그인" className="ask">
            <p>만 14세 이상만 로그인할 수 있습니다. 로그인하면 <Link href="/terms" onClick={() => ask.current!.close()}>이용약관</Link>에 동의한 것으로 봅니다.</p>
            <button type="button" className="make" onClick={() => { ask.current!.close(); signIn(pathname) }}>구글로 로그인</button>
            <button type="button" className="back" {...byBrowser('close')} onClick={() => ask.current!.close()}>닫기</button>
          </dialog>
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
