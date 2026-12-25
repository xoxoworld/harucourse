import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { dateRange } from '../../../lib/course-request'
import { getUser } from '../../../server/auth'
import { getPopup, NOT_FOUND } from '../../../server/popups'
import { PopupForm } from '../../popup-form'
import { SignInPrompt } from '../../sign-in-prompt'

export const metadata: Metadata = { title: '팝업 고치기 | 하루코스' }

async function Edit({ params }: Pick<PageProps<'/popups/[id]'>, 'params'>) {
  const user = await getUser(await headers())
  if (!user) return <SignInPrompt>팝업을 고치려면 로그인하세요.</SignInPrompt>
  const popup = await getPopup(user.id, (await params).id)
  if (!popup) return <p>{NOT_FOUND}</p>
  const { id, title, lat, lng, firstDay, lastDay, opens, closes, url } = popup
  return <PopupForm popup={{ id, title, lat, lng, firstDay, lastDay, opens, closes, url }} today={dateRange(new Date()).first} />
}

export default function PopupPage({ params }: PageProps<'/popups/[id]'>) {
  return (
    <main className="page">
      <h1 className="sign">팝업 고치기</h1>
      <Suspense fallback={<p>불러오는 중입니다.</p>}><Edit params={params} /></Suspense>
      <p><Link href="/popups" className="alone">내 팝업 목록</Link></p>
    </main>
  )
}
