import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { dateRange } from '../../lib/course-request'
import { clock, courseTitle, dayText } from '../../lib/course-text'
import { getUser } from '../../server/auth'
import { listCourses } from '../../server/saved-courses'
import { SignInPrompt } from '../sign-in-prompt'

export const metadata: Metadata = { title: '내 코스 | 하루코스' }

async function Courses() {
  const user = await getUser(await headers())
  if (!user) return <SignInPrompt>저장한 코스를 보려면 로그인하세요.</SignInPrompt>
  const courses = await listCourses(user.id)
  if (!courses.length) return <p>저장한 코스가 없습니다.</p>
  const today = dateRange(new Date()).first
  // 나머지는 최근에 고친 순서 그대로 둔다.
  const ordered = [...courses.filter(({ date }) => date === today), ...courses.filter(({ date }) => date !== today)]
  return (
    <ul className="saved-list">
      {ordered.map(({ id, areaId, date, start, end, stops, shareId }) => (
        <li key={id}>
          <Link href={`/courses/${id}`}>
            <h2>{courseTitle(areaId)}</h2>
            <span>{date === today && <><strong>오늘</strong> </>}{dayText(date)}, {clock(start)}부터 {clock(end)}까지{shareId && ', 공유 중'}</span>
            <span>{stops.map(({ title }) => title).join(', ')}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function CoursesPage() {
  return (
    <main className="page">
      <h1 className="sign">내 코스</h1>
      {/* 버튼도 목록과 함께 나와야 밀려 내려가지 않는다. */}
      <Suspense fallback={<p>불러오는 중입니다.</p>}>
        <Courses />
        <Link href="/" className="make">코스 만들기</Link>
      </Suspense>
    </main>
  )
}
