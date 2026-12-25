import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { dateRange } from '../../../lib/course-request'
import { getUser } from '../../../server/auth'
import { PopupForm } from '../../popup-form'
import { SignInPrompt } from '../../sign-in-prompt'

export const metadata: Metadata = { title: '팝업 등록 | 하루코스' }

async function New() {
  const user = await getUser(await headers())
  return user ? <PopupForm today={dateRange(new Date()).first} /> : <SignInPrompt>팝업을 등록하려면 로그인하세요.</SignInPrompt>
}

export default function NewPopupPage() {
  return (
    <main className="page">
      <h1 className="sign">팝업 등록</h1>
      <Suspense fallback={<p>불러오는 중입니다.</p>}><New /></Suspense>
      <p><Link href="/popups" className="alone">내 팝업 목록</Link></p>
    </main>
  )
}
