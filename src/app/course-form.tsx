'use client'

import Link from 'next/link'
import { Suspense, use, type RefObject, type SubmitEvent } from 'react'
import { AREAS, type Area } from '../lib/areas'
import { FIRST_START, LAST_END, MAX_NOTE, TASTE_NAMES, TASTES, TIME_STEP, type CourseRequest, type Taste } from '../lib/course-request'
import { clock } from '../lib/course-text'
import type { Account } from './save-course'

const TIMES = Array.from({ length: (LAST_END - FIRST_START) / TIME_STEP + 1 }, (_, i) => FIRST_START + i * TIME_STEP)
/** 서쪽 역부터 */
const LINE = [...AREAS].sort((a, b) => a.lng - b.lng)

type Props = { headingRef: RefObject<HTMLHeadingElement | null>; first: string; last: string; pending: boolean; error: string; account: Promise<Account>; onMake: (request: CourseRequest) => void }

/** 등록한 팝업은 그 사람의 코스에만 들어가므로 로그인한 사람에게만 보인다. */
function PopupTaste({ account }: { account: Promise<Account> }) {
  if (use(account) !== 'on') return null
  return (
    <>
      <label><input type="checkbox" name="taste" value="popup" /><span>{TASTE_NAMES.popup}</span></label>
      <Link href="/popups">내 팝업 관리</Link>
    </>
  )
}

export function CourseForm({ headingRef, first, last, pending, error, account, onMake }: Props) {
  const tomorrow = new Date(Date.parse(first) + 86_400_000).toISOString().slice(0, 10)

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onMake({
      areaId: data.get('areaId') as Area['id'],
      date: String(data.get('date')),
      start: Number(data.get('start')),
      end: Number(data.get('end')),
      tastes: data.getAll('taste') as Taste[],
      note: String(data.get('note')),
    })
  }

  return (
    <form className="form" onSubmit={submit}>
      <h1 ref={headingRef} tabIndex={-1} className="sign">하루코스</h1>
      <p className="lead">어느 역에서 하루를 보낼까요? 문 연 곳만 골라 갈 수 있는 순서로 이어 드립니다.</p>

      <fieldset className="line">
        <legend>동네</legend>
        {LINE.map((area) => (
          <label key={area.id} className="station">
            <input type="radio" name="areaId" value={area.id} defaultChecked={area.id === 'seongsu'} />
            <span>{area.name}</span>
          </label>
        ))}
      </fieldset>

      <div className="when">
        <label className="field">
          날짜
          <input type="date" name="date" min={first} max={last} defaultValue={tomorrow} required />
        </label>
        <label className="field">
          시작하는 시각
          <select name="start" defaultValue={12 * 60}>
            {TIMES.map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
        <label className="field">
          끝나는 시각
          <select name="end" defaultValue={19 * 60}>
            {TIMES.map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="tastes">
        <legend>취향</legend>
        {TASTES.filter((taste) => taste !== 'popup').map((taste) => (
          <label key={taste}>
            <input type="checkbox" name="taste" value={taste} defaultChecked={taste === 'food' || taste === 'cafe'} />
            <span>{TASTE_NAMES[taste]}</span>
          </label>
        ))}
        <Suspense><PopupTaste account={account} /></Suspense>
      </fieldset>

      <label className="field">
        바라는 점
        <input type="text" name="note" maxLength={MAX_NOTE} placeholder="조용한 곳 위주로" aria-describedby="note-hint" autoComplete="off" />
      </label>
      <p id="note-hint" className="hint">안 써도 됩니다. 개인정보를 쓰지 마세요. AI 개선에 쓰일 수 있습니다.</p>

      <p role="alert" className="error">{error}</p>
      <button type="submit" className="make" aria-disabled={pending}>코스 만들기</button>
      <p role="status" className="hint">{pending && '코스를 만들고 있습니다. 1분 가까이 걸릴 수 있습니다.'}</p>
    </form>
  )
}
