'use client'

import Link from 'next/link'
import { CONTACT_URL } from '../lib/site'

export default function ErrorPage() {
  return (
    <main className="page">
      <h1 className="sign">열지 못했습니다</h1>
      <p>지금은 화면을 불러올 수 없습니다. 잠시 뒤 다시 열어 주세요.</p>
      <button type="button" onClick={() => window.location.reload()}>다시 열기</button>
      <Link href="/" className="make">코스 만들기</Link>
      <p>계속 안 되면 <a href={CONTACT_URL} target="_blank" rel="noopener">GitHub 이슈</a>로 알려 주세요.</p>
    </main>
  )
}
