'use client'

import Link from 'next/link'
import { Suspense, use, useRef, useState, type RefObject, type SubmitEvent } from 'react'
import { AREAS, type Area } from '../lib/areas'
import { FIRST_START, LAST_END, MAX_LENGTH, MAX_NOTE, MIN_LENGTH, TASTE_NAMES, TASTES, TIME_STEP, type CourseRequest, type Taste } from '../lib/course-request'
import { clock } from '../lib/course-text'
import { AreaPicker } from './area-picker'
import type { Account } from './save-course'

const TIMES = Array.from({ length: (LAST_END - FIRST_START) / TIME_STEP + 1 }, (_, i) => FIRST_START + i * TIME_STEP)
/** 이보다 넓은 동네에서는 걷기 어려운 곳이 섞인다. */
const WALKABLE_KM = 1.5

type Props = { initial?: CourseRequest; headingRef: RefObject<HTMLHeadingElement | null>; first: string; last: string; pending: boolean; stopped: boolean; error: string; account: Promise<Account>; onMake: (request: CourseRequest) => void; onStop: () => void }

/** 등록한 팝업은 그 사람의 코스에만 들어가므로 로그인한 사람에게만 보인다. */
function PopupTaste({ account, checked }: { account: Promise<Account>; checked?: boolean }) {
  if (use(account) !== 'on') return null
  return (
    <>
      <label><input type="checkbox" name="taste" value="popup" defaultChecked={checked} /><span>{TASTE_NAMES.popup}</span></label>
      <Link href="/popups">내 팝업 관리</Link>
    </>
  )
}

export function CourseForm({ initial, headingRef, first, last, pending, stopped, error, account, onMake, onStop }: Props) {
  const [area, setArea] = useState<Area>(AREAS.find(({ id }) => id === initial?.areaId) ?? AREAS[0])
  const [start, setStart] = useState(initial?.start ?? 12 * 60)
  const [end, setEnd] = useState(initial?.end ?? 19 * 60)
  const makeButton = useRef<HTMLButtonElement>(null)
  const tomorrow = new Date(Date.parse(first) + 86_400_000).toISOString().slice(0, 10)

  /** 끝나는 시각은 만들 수 있는 길이를 벗어날 때만 따라 옮긴다. */
  function changeStart(next: number) {
    setStart(next)
    setEnd(Math.min(Math.max(end, next + MIN_LENGTH), next + MAX_LENGTH))
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onMake({
      areaId: area.id,
      date: String(data.get('date')),
      start,
      end,
      tastes: data.getAll('taste') as Taste[],
      note: String(data.get('note')),
    })
  }

  return (
    <form className="form" onSubmit={submit}>
      <h1 ref={headingRef} tabIndex={-1} className="sign">하루코스</h1>
      <p className="lead">어느 역에서 하루를 보낼까요? AI가 문 연 곳만 골라 갈 수 있는 순서로 이어 드립니다.</p>

      <AreaPicker area={area} onChange={setArea} />
      <p className="hint" role="status">
        {area.radiusKm > WALKABLE_KM && `역에서 ${area.radiusKm}km까지 찾습니다. 대중교통으로 이동하는 곳이 있을 수 있습니다.`}
      </p>

      <div className="when">
        <label className="field">
          날짜
          <input type="date" name="date" min={first} max={last} defaultValue={initial?.date ?? tomorrow} required />
        </label>
        <label className="field">
          시작하는 시각
          <select name="start" value={start} onChange={(event) => changeStart(Number(event.target.value))}>
            {TIMES.filter((time) => time + MIN_LENGTH <= LAST_END).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
        <label className="field">
          끝나는 시각
          <select name="end" value={end} onChange={(event) => setEnd(Number(event.target.value))}>
            {TIMES.filter((time) => time >= start + MIN_LENGTH && time <= start + MAX_LENGTH).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
      </div>
      <p className="hint">{MIN_LENGTH / 60}시간에서 {MAX_LENGTH / 60}시간까지 짤 수 있습니다.</p>

      <fieldset className="tastes">
        <legend>취향</legend>
        {TASTES.filter((taste) => taste !== 'popup').map((taste) => (
          <label key={taste}>
            <input type="checkbox" name="taste" value={taste} defaultChecked={(initial?.tastes ?? ['food', 'cafe']).includes(taste)} />
            <span>{TASTE_NAMES[taste]}</span>
          </label>
        ))}
        <Suspense><PopupTaste account={account} checked={initial?.tastes.includes('popup')} /></Suspense>
      </fieldset>

      <label className="field">
        바라는 점
        <input type="text" name="note" maxLength={MAX_NOTE} defaultValue={initial?.note} placeholder="조용한 곳 위주로" aria-describedby="note-hint" autoComplete="off" />
      </label>
      <p id="note-hint" className="hint">안 써도 됩니다. 개인정보를 쓰지 마세요. AI 개선에 쓰일 수 있습니다.</p>

      <p role="alert" className="error">{error}</p>
      <button ref={makeButton} type="submit" className="make" aria-disabled={pending}>코스 만들기</button>
      <p role="status" className="hint">
        {pending && '코스를 만들고 있습니다. 1분 가까이 걸릴 수 있습니다.'}
        {stopped && '그만두었습니다. 오늘 만들 수 있는 횟수는 줄었을 수 있습니다.'}
      </p>
      {pending && (
        <>
          <div className="riding" aria-hidden="true" />
          {/* 누른 버튼이 사라지므로 초점을 만들기 버튼으로 옮긴다. */}
          <button type="button" className="back" onClick={() => { makeButton.current?.focus(); onStop() }}>그만두기</button>
        </>
      )}
    </form>
  )
}
