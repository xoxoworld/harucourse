'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useGoogleSignIn } from './use-google-sign-in'

export function SignInPrompt({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [said, setSaid] = useState('')
  const signIn = useGoogleSignIn(setSaid)
  return (
    <>
      <p>{children}</p>
      <button type="button" className="make" onClick={() => signIn(pathname)}>구글로 로그인</button>
      <p>만 14세 이상만 로그인할 수 있습니다. 로그인하면 <Link href="/terms">이용약관</Link>에 동의한 것으로 봅니다.</p>
      <p role="status">{said}</p>
    </>
  )
}
