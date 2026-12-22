'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { signInWithGoogle } from '../lib/auth-client'

export function SignInPrompt() {
  const pathname = usePathname()
  const [said, setSaid] = useState('')
  return (
    <>
      <p>저장한 코스를 보려면 로그인하세요.</p>
      <button type="button" onClick={async () => setSaid((await signInWithGoogle(pathname)) ?? '')}>구글로 로그인</button>
      <p role="status">{said}</p>
    </>
  )
}
