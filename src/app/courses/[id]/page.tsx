import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Suspense } from 'react'
import { courseTitle } from '../../../lib/course-text'
import { getUser } from '../../../server/auth'
import { getCourse, NOT_FOUND } from '../../../server/saved-courses'
import { SavedCourse } from '../../saved-course'
import { SignInPrompt } from '../../sign-in-prompt'
import { CourseControls } from './course-controls'

export const metadata: Metadata = { title: '내 코스 | 하루코스' }

async function Course({ params }: Pick<PageProps<'/courses/[id]'>, 'params'>) {
  const user = await getUser(await headers())
  const course = user && await getCourse(user.id, (await params).id)
  const list = <p><Link href="/courses" className="alone">내 코스 목록</Link></p>
  if (!course) return (
    <main className="page">
      <h1 className="sign">내 코스</h1>
      {user ? <p>{NOT_FOUND}</p> : <SignInPrompt>저장한 코스를 보려면 로그인하세요.</SignInPrompt>}
      {list}
    </main>
  )
  const { id, shareId, ...shown } = course
  return (
    <main className="wide">
      <SavedCourse course={shown} now={new Date().getTime()}><CourseControls id={id} title={courseTitle(shown.areaId)} shareId={shareId} /></SavedCourse>
      {list}
    </main>
  )
}

export default function CoursePage({ params }: PageProps<'/courses/[id]'>) {
  return <Suspense fallback={<main className="wide"><p className="loading coming">불러오는 중입니다.</p></main>}><Course params={params} /></Suspense>
}
