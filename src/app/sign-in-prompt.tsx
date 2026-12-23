'use client'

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
      <button type="button" onClick={() => signIn(pathname)}>구글로 로그인</button>
      <p role="status">{said}</p>
    </>
  )
}
