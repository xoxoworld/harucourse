'use client'

import Link from 'next/link'
import { use } from 'react'

/** off: 로그인 설정이 없는 서버 */
export type Account = 'on' | 'signed-out' | 'off'

type Props = { account: Promise<Account>; signedOut: boolean; savedId: string | null; changed: boolean; pending: boolean; onSave: () => void; onSignIn: () => void }

export function SaveCourse({ account, signedOut, savedId, changed, pending, onSave, onSignIn }: Props) {
  const state = use(account)
  if (state === 'off') return null
  const mustSignIn = signedOut || state === 'signed-out'
  return (
    <div className="save">
      {savedId && <Link href={`/courses/${savedId}`}>내 코스에서 보기</Link>}
      {(!savedId || changed) && (
        <button type="button" aria-disabled={pending} onClick={mustSignIn ? onSignIn : onSave}>
          {mustSignIn ? '로그인하고 저장' : savedId ? '바뀐 코스 저장' : '이 코스 저장'}
        </button>
      )}
    </div>
  )
}
