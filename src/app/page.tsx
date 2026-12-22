import { connection } from 'next/server'
import { Suspense } from 'react'
import { dateRange } from '../lib/course-request'
import { CoursePlanner } from './course-planner'

async function Planner() {
  await connection() // 날짜 범위는 접속한 날에 따라 달라진다.
  return <CoursePlanner {...dateRange(new Date())} />
}

export default function Home() {
  return (
    <main>
      <Suspense fallback={<p className="loading">불러오는 중입니다.</p>}>
        <Planner />
      </Suspense>
    </main>
  )
}
