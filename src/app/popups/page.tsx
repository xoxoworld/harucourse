import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { dateRange } from '../../lib/course-request'
import { clock, dayText, fromStation } from '../../lib/course-text'
import { getUser } from '../../server/auth'
import { listPopups } from '../../server/popups'
import { SignInPrompt } from '../sign-in-prompt'

export const metadata: Metadata = { title: '내 팝업 | 하루코스' }

async function Popups() {
  const user = await getUser(await headers())
  if (!user) return <SignInPrompt>팝업을 등록하려면 로그인하세요.</SignInPrompt>
  const popups = await listPopups(user.id)
  const today = dateRange(new Date()).first
  return (
    <>
      <p><Link href="/popups/new">팝업 등록</Link></p>
      {!popups.length && <p>등록한 팝업이 없습니다.</p>}
      <ul className="popup-list">
        {popups.map(({ id, title, lat, lng, firstDay, lastDay, opens, closes, url }) => (
          <li key={id}>
            <h2><Link href={`/popups/${id}`}>{title}</Link></h2>
            {lastDay < today && <p className="unsure">끝남</p>}
            <p>{dayText(firstDay)}부터 {dayText(lastDay)}까지</p>
            <p>{opens === null || closes === null ? '영업시간 미확인' : `${clock(opens)}부터 ${clock(closes)}까지`}</p>
            <p>{fromStation({ lat, lng })}</p>
            {url && <p><a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${title} 링크 열기`}>링크 열기</a></p>}
          </li>
        ))}
      </ul>
    </>
  )
}

export default function PopupsPage() {
  return (
    <main className="page">
      <h1 className="sign">내 팝업</h1>
      <p>등록한 팝업은 내 코스에만 들어갑니다. 코스를 만들 때 취향에서 &quot;팝업&quot;을 고르면 그날 하는 곳을 후보에 넣습니다.</p>
      <Suspense fallback={<p>불러오는 중입니다.</p>}><Popups /></Suspense>
      <p><Link href="/">코스 만들기</Link></p>
    </main>
  )
}
