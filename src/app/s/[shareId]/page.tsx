import type { Metadata } from 'next'
import Link from 'next/link'
import { cache, Suspense } from 'react'
import { clock, courseTitle, dayText } from '../../../lib/course-text'
import { getShared } from '../../../server/saved-courses'
import { SavedCourse } from '../../saved-course'

type Props = PageProps<'/s/[shareId]'>
const read = cache(getShared)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await read((await params).shareId)
  const robots = { index: false, follow: false }
  if (!course) return { title: '하루코스', robots }
  const { areaId, date, start, end, stops } = course
  const title = courseTitle(areaId)
  return {
    title,
    // 공유를 꺼도 이미 보낸 대화방에는 미리보기가 남으므로 갈 곳의 이름은 넣지 않는다.
    description: `${dayText(date)}, ${clock(start)}부터 ${clock(end)}까지 ${stops.length}곳을 갑니다`,
    robots,
    openGraph: { type: 'website', siteName: '하루코스', locale: 'ko_KR', images: { url: `/og/${areaId}.png`, width: 1200, height: 630, alt: title } },
  }
}

async function Shared({ params }: Pick<Props, 'params'>) {
  const course = await read((await params).shareId)
  const again = <Link href="/" className="make">나도 코스 만들기</Link>
  if (!course) return <main className="page"><h1 className="sign">공유한 코스</h1><p>공유가 끝났거나 없는 코스입니다.</p>{again}</main>
  return <main className="wide"><SavedCourse course={course} now={new Date().getTime()} />{again}</main>
}

export default function SharedPage({ params }: Props) {
  return <Suspense fallback={<main className="wide"><p className="loading coming">불러오는 중입니다.</p></main>}><Shared params={params} /></Suspense>
}
