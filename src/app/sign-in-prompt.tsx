'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { useGoogleSignIn } from './use-google-sign-in'

export function SignInPrompt() {
  const pathname = usePathname()
  const [said, setSaid] = useState('')
  const signIn = useGoogleSignIn(setSaid)
  return (
    <>
      <p>저장한 코스를 보려면 로그인하세요.</p>
      <button type="button" onClick={() => signIn(pathname)}>구글로 로그인</button>
      <p role="status">{said}</p>
    </>
  )
}
