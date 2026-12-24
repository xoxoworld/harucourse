import { headers } from 'next/headers'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { dateRange } from '../lib/course-request'
import { getAuth, getUser } from '../server/auth'
import { CoursePlanner } from './course-planner'
import type { Account } from './save-course'

async function readAccount(): Promise<Account> {
  const requestHeaders = await headers()
  if (!getAuth()) return 'off'
  // DB가 멈춰도 코스 만들기는 되어야 한다.
  return (await getUser(requestHeaders).catch(() => null)) ? 'on' : 'signed-out'
}

async function Planner() {
  await connection() // 날짜 범위는 접속한 날에 따라 달라진다.
  // 로그인 확인을 기다리지 않고 조건부터 보여 준다.
  return <CoursePlanner {...dateRange(new Date())} account={readAccount()} />
}

export default function Home() {
  return (
    <main className="wide">
      <Suspense fallback={<p className="loading coming">불러오는 중입니다.</p>}>
        <Planner />
      </Suspense>
    </main>
  )
}
