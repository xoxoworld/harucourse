'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { keepDraft, openCourse, takeDraft, type Draft } from '../lib/course-draft'
import { sampleUrl, type CourseRequest } from '../lib/course-request'
import { HOME_AGAIN } from '../lib/go-home'
import type { CourseResult } from '../server/make-course'
import { CourseForm } from './course-form'
import { CourseView, type Resumed } from './course-view'
import { loadSdk } from './kakao-sdk'
import type { Account } from './save-course'
import { Story } from './story'

export function CoursePlanner({ first, last, account }: { first: string; last: string; account: Promise<Account> }) {
  const [made, setMade] = useState<{ request: CourseRequest; course: CourseResult; resumed?: Resumed } | null>(null)
  const [initial, setInitial] = useState<CourseRequest>()
  const [pending, setPending] = useState<'make' | 'sample' | null>(null)
  const [error, setError] = useState('')
  // 화면이 다시 그려지기 전에 또 눌러도 한 번만 보낸다.
  const busy = useRef(false)
  const asking = useRef<AbortController>(null)
  const [stopped, setStopped] = useState(false)
  const formHeading = useRef<HTMLHeadingElement>(null)

  // 로그인하러 다녀왔으면 고치던 코스를 다시 편다. 구글에서 뒤로 왔을 때는 주소에 표시가 없다.
  useEffect(() => {
    const login = new URLSearchParams(window.location.search).get('login')
    if (login) window.history.replaceState(null, '', '/')
    const draft: Draft | null = takeDraft(() => window.sessionStorage, Date.now())
    if (!draft) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장소는 화면이 뜬 뒤에만 읽을 수 있다
    setInitial(draft.request)
    setMade({ request: draft.request, course: draft.course, resumed: { start: draft.start, saved: draft.saved, login } })
  }, [])

  // 구글에서 뒤로 와 화면이 그대로 살아났으면 맡겨 둔 것은 필요 없다. 두면 나중에 새 코스를 덮는다.
  useEffect(() => {
    const drop = (event: PageTransitionEvent) => { if (event.persisted) takeDraft(() => window.sessionStorage, Date.now()) }
    window.addEventListener('pageshow', drop)
    return () => window.removeEventListener('pageshow', drop)
  }, [])

  // 길찾기로 카카오맵에 다녀오는 사이 휴대폰이 탭을 비우기도 한다. 가려질 때 맡기고, 살아서 돌아오면 버린다.
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === 'visible') takeDraft(() => window.sessionStorage, Date.now())
      else if (openCourse.current) keepDraft(() => window.sessionStorage, openCourse.current, Date.now())
    }
    document.addEventListener('visibilitychange', away)
    return () => document.removeEventListener('visibilitychange', away)
  }, [])

  async function make(request: CourseRequest, kind: 'make' | 'sample' = 'make') {
    if (busy.current) return
    busy.current = true
    setPending(kind)
    setError('')
    setStopped(false)
    // 코스를 기다리는 동안 지도도 받아 둔다. 실패는 지도를 그릴 때 알린다.
    loadSdk().catch(() => {})
    const { signal } = (asking.current = new AbortController())
    try {
      const response = await (kind === 'sample' ? fetch(sampleUrl(request), { signal }) : fetch('/api/courses', { method: 'POST', body: JSON.stringify(request), signal }))
      const body = await response.json()
      if (response.ok) {
        setMade({ request, course: body })
        window.scrollTo(0, 0)
      } else setError(body.message)
    } catch {
      if (signal.aborted) setStopped(true)
      else setError('코스를 만들지 못했습니다. 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      busy.current = false
      setPending(null)
    }
  }

  function back() {
    flushSync(() => setMade(null))
    formHeading.current?.focus()
  }

  useEffect(() => {
    if (!made) return
    window.addEventListener(HOME_AGAIN, back)
    return () => window.removeEventListener(HOME_AGAIN, back)
  }, [made])

  return (
    <>
      {/* 조건을 바꾸러 돌아왔을 때 고른 값이 남도록 숨기기만 한다. */}
      <div id="make" hidden={!!made}>
        {/* 되살린 조건은 처음 값이므로 폼을 새로 그린다. */}
        <CourseForm key={initial ? 'resumed' : 'new'} initial={initial} headingRef={formHeading} first={first} last={last} pending={pending} stopped={stopped} error={error} account={account} onMake={make} onSample={(request) => make(request, 'sample')} onStop={() => asking.current?.abort()} />
        <Story />
      </div>
      {made && <CourseView {...made} account={account} onBack={back} />}
    </>
  )
}
