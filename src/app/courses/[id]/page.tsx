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
  if (!user) return <div className="page"><SignInPrompt>저장한 코스를 보려면 로그인하세요.</SignInPrompt></div>
  const course = await getCourse(user.id, (await params).id)
  if (!course) return <p className="loading">{NOT_FOUND}</p>
  const { id, shareId, ...shown } = course
  return <SavedCourse course={shown} now={new Date().getTime()}><CourseControls id={id} title={courseTitle(shown.areaId)} shareId={shareId} /></SavedCourse>
}

export default function CoursePage({ params }: PageProps<'/courses/[id]'>) {
  return (
    <main className="wide">
      <Suspense fallback={<p className="loading coming">불러오는 중입니다.</p>}><Course params={params} /></Suspense>
      <p><Link href="/courses">내 코스 목록</Link></p>
    </main>
  )
}
