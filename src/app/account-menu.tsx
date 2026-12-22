'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { authClient, signInWithGoogle } from '../lib/auth-client'

export function AccountMenu({ name }: { name: string | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const [said, setSaid] = useState('')

  async function signOut() {
    const { error } = await authClient.signOut()
    if (error) setSaid('로그아웃하지 못했습니다. 다시 눌러 주세요.')
    else router.refresh()
  }

  return (
    <>
      {name === null ? (
        <button type="button" onClick={async () => setSaid((await signInWithGoogle(pathname)) ?? '')}>구글로 로그인</button>
      ) : (
        <>
          <span className="name">{name}</span>
          <Link href="/courses">내 코스</Link>
          <button type="button" onClick={signOut}>로그아웃</button>
        </>
      )}
      <p className="account-said" role="status">{said}</p>
    </>
  )
}
