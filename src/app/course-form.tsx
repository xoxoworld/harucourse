'use client'

import Link from 'next/link'
import { Suspense, use, useEffect, useRef, useState, type RefObject, type SubmitEvent } from 'react'
import { AREAS, type Area } from '../lib/areas'
import { earliestStart, FIRST_START, LAST_END, MAX_LENGTH, MAX_NOTE, MIN_LENGTH, TASTE_NAMES, TASTES, TIME_STEP, type CourseRequest, type Taste } from '../lib/course-request'
import { clock } from '../lib/course-text'
import { AreaPicker } from './area-picker'
import { MustPicker } from './must-picker'
import type { Account } from './save-course'
import { useReady } from './use-ready'
import { STOPPED, Waiting } from './waiting'

const LAST_START = LAST_END - MIN_LENGTH
const fitEnd = (start: number, end: number) => Math.min(Math.max(end, start + MIN_LENGTH), start + MAX_LENGTH, LAST_END)
const TIMES = Array.from({ length: (LAST_END - FIRST_START) / TIME_STEP + 1 }, (_, i) => FIRST_START + i * TIME_STEP)
const TOO_LATE = '오늘은 남은 시간이 모자랍니다. 다른 날을 골라 주세요.'
/** 오늘 남은 시간이 모자라면 고를 시각이 없으므로 그대로 두고 다른 날을 고르게 한다. */
const laterStart = (start: number, earliest: number) => (earliest > LAST_START ? start : Math.max(start, earliest))
/** 이보다 넓은 동네에서는 걷기 어려운 곳이 섞인다. */
const WALKABLE_KM = 1.5

type Props = { initial?: CourseRequest; headingRef: RefObject<HTMLHeadingElement | null>; first: string; last: string; pending: 'make' | 'sample' | null; stopped: boolean; error: string; account: Promise<Account>; onMake: (request: CourseRequest) => void; onSample: (request: CourseRequest) => void; onStop: () => void }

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

export function CourseForm({ initial, headingRef, first, last, pending, stopped, error, account, onMake, onSample, onStop }: Props) {
  const [area, setArea] = useState<Area>(AREAS.find(({ id }) => id === initial?.areaId) ?? AREAS[0])
  // 오늘을 고르면 이미 지난 시각은 뺀다.
  const [earliest, setEarliest] = useState(() => (initial ? earliestStart(initial.date, new Date()) : FIRST_START))
  // 고른 시각은 그대로 두고, 날짜에 맞춘 시각을 보여 주고 보낸다. 날짜를 되돌리면 고른 시각도 돌아온다.
  const [picked, setPicked] = useState({ start: initial?.start ?? 12 * 60, end: initial?.end ?? 19 * 60 })
  const start = laterStart(picked.start, earliest)
  const end = fitEnd(start, picked.end)
  const tooLate = earliest > LAST_START
  const [refused, setRefused] = useState('')
  const [must, setMust] = useState(initial?.must ?? [])
  const [emptied, setEmptied] = useState(false)
  const ready = useReady()
  const form = useRef<HTMLFormElement>(null)
  const makeButton = useRef<HTMLButtonElement>(null)
  const tomorrow = new Date(Date.parse(first) + 86_400_000).toISOString().slice(0, 10)

  // 화면이 준비되기 전에 바꾼 동네와 날짜, 시각은 React가 모르므로 한 번 읽어 온다.
  useEffect(() => {
    if (initial) return
    const read = (name: string) => (form.current!.elements.namedItem(name) as HTMLInputElement | RadioNodeList).value
    const inRegion = AREAS.filter(({ region }) => region === read('region'))
    setArea(inRegion.find(({ id }) => id === read('area')) ?? inRegion[0])
    setPicked({ start: Number(read('start')), end: Number(read('end')) })
    setEarliest(earliestStart(read('date'), new Date()))
  }, [initial])

  function changeArea(next: Area) {
    setArea(next)
    setEmptied(must.length > 0)
    setMust([])
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    // 날짜를 고른 뒤 시간이 흘렀을 수 있다. 시각이 바뀌면 보내지 않고 먼저 보여 준다.
    const now = earliestStart(String(data.get('date')), new Date())
    setEarliest(now)
    const why = now > LAST_START ? TOO_LATE : now > start ? '이미 지난 시각이라 시작 시각을 늦췄습니다. 확인하고 다시 눌러 주세요.' : ''
    setRefused(why)
    if (why) return
    onMake({
      areaId: area.id,
      date: String(data.get('date')),
      start,
      end,
      tastes: data.getAll('taste') as Taste[],
      note: String(data.get('note')),
      ...(must.length > 0 && { must }),
    })
  }

  return (
    <form ref={form} className="form" onSubmit={submit}>
      <h1 ref={headingRef} tabIndex={-1} className="sign">하루코스</h1>
      <p className="lead">어느 역에서 하루를 보낼까요? AI가 문 연 곳만 골라 갈 수 있는 순서로 이어 드립니다.</p>

      <AreaPicker area={area} onChange={changeArea} />
      <button
        type="button" className="back" disabled={!ready} aria-disabled={!!pending}
        onClick={() => onSample({ areaId: area.id, date: tomorrow, start: 12 * 60, end: 19 * 60, tastes: ['food', 'cafe', 'culture'], note: '' })}
      >
        {area.name} 예시 코스 보기
      </button>
      <p className="hint" role="status">
        {area.radiusKm > WALKABLE_KM && `역에서 ${area.radiusKm}km까지 찾습니다. 대중교통으로 이동하는 곳이 있을 수 있습니다.`}
      </p>

      <div className="when">
        <label className="field">
          날짜
          <input type="date" name="date" min={first} max={last} defaultValue={initial?.date ?? tomorrow} onChange={(event) => { setRefused(''); setEarliest(earliestStart(event.target.value, new Date())) }} required />
        </label>
        <label className="field">
          시작하는 시각
          <select name="start" value={start} onChange={(event) => setPicked({ ...picked, start: Number(event.target.value) })}>
            {TIMES.filter((time) => time <= LAST_START && (tooLate || time >= earliest)).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
        <label className="field">
          끝나는 시각
          <select name="end" value={end} onChange={(event) => setPicked({ ...picked, end: Number(event.target.value) })}>
            {TIMES.filter((time) => time >= start + MIN_LENGTH && time <= start + MAX_LENGTH).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
          </select>
        </label>
      </div>
      <p className="hint" role="status">
        {tooLate ? TOO_LATE : `${MIN_LENGTH / 60}시간에서 ${MAX_LENGTH / 60}시간까지 짤 수 있습니다.`}
      </p>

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

      <MustPicker key={area.id} areaId={area.id} ids={must} onChange={(ids) => { setMust(ids); setEmptied(false) }} />
      <p className="hint" role="status">{emptied && '동네가 바뀌어 꼭 갈 곳을 비웠습니다.'}</p>

      <label className="field">
        바라는 점
        <input type="text" name="note" maxLength={MAX_NOTE} defaultValue={initial?.note} placeholder="조용한 곳 위주로" aria-describedby="note-hint" autoComplete="off" />
      </label>
      <p id="note-hint" className="hint">안 써도 됩니다. 개인정보를 쓰지 마세요. AI 개선에 쓰일 수 있습니다.</p>

      <div className="submit">
        <p role="alert" className="error">{refused || error}</p>
        <button ref={makeButton} type="submit" className="make" disabled={!ready} aria-disabled={!!pending}>코스 만들기</button>
        <p role="status" className="hint">
          {pending === 'make' && '코스를 만들고 있습니다. 1분 가까이 걸릴 수 있습니다.'}
          {pending === 'sample' && '예시 코스를 불러오고 있습니다.'}
          {stopped && STOPPED}
        </p>
        {pending === 'make' && <Waiting returnTo={makeButton} onStop={onStop} />}
      </div>
    </form>
  )
}
