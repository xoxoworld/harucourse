import type { Metadata } from 'next'
import Link from 'next/link'
import { cache, Suspense } from 'react'
import { courseTitle } from '../../../lib/course-text'
import { getShared } from '../../../server/saved-courses'
import { SavedCourse } from '../../saved-course'

type Props = PageProps<'/s/[shareId]'>
const read = cache(getShared)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await read((await params).shareId)
  return { title: course ? courseTitle(course.areaId) : '하루코스', robots: { index: false, follow: false } }
}

async function Shared({ params }: Pick<Props, 'params'>) {
  const course = await read((await params).shareId)
  return course ? <SavedCourse course={course} now={new Date().getTime()} /> : <p className="loading">공유가 끝났거나 없는 코스입니다.</p>
}

export default function SharedPage({ params }: Props) {
  return (
    <main>
      <Suspense fallback={<p className="loading coming">불러오는 중입니다.</p>}><Shared params={params} /></Suspense>
      <p><Link href="/">나도 코스 만들기</Link></p>
    </main>
  )
}
