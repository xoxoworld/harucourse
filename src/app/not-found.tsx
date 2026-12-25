import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: '없는 화면 | 하루코스' }

export default function NotFound() {
  return (
    <main className="page">
      <h1 className="sign">없는 화면입니다</h1>
      <p>주소가 바뀌었거나 잘못 적힌 것 같습니다.</p>
      <p><Link href="/">코스 만들기</Link></p>
    </main>
  )
}
