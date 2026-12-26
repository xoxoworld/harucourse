'use client'

import { Suspense, use, useEffect, useRef, useState, type RefObject, type SubmitEvent } from 'react'
import { AREAS, type Area } from '../lib/areas'
import { earliestStart, FIRST_START, LAST_END, MAX_LENGTH, MAX_NOTE, MIN_LENGTH, sampleRequest, TASTE_NAMES, TASTES, TIME_STEP, type CourseRequest, type Taste } from '../lib/course-request'
import { clock } from '../lib/course-text'
import { AreaPicker, NextStation } from './area-picker'
import { MustPicker } from './must-picker'
import { Preview } from './preview'
import type { Account } from './save-course'
import { TasteDot } from './taste-dot'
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
/** 오늘부터 바로 고를 수 있는 날. 그다음은 "다른 날"에서 고른다. */
const NEAR_DAYS = 4
const dayAfter = (first: string, days: number) => new Date(Date.parse(first) + days * 86_400_000).toISOString().slice(0, 10)
const weekday = (date: string) => new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date))
function pickedDate(form: HTMLFormElement) {
  const data = new FormData(form)
  return String(data.get(data.get('day') === 'other' ? 'date' : 'day'))
}

type Props = { initial?: CourseRequest; headingRef: RefObject<HTMLHeadingElement | null>; first: string; last: string; pending: 'make' | 'sample' | null; stopped: boolean; error: string; account: Promise<Account>; onMake: (request: CourseRequest) => void; onSample: (request: CourseRequest) => void; onStop: () => void }

/** 등록한 팝업은 그 사람의 코스에만 들어가므로 로그인한 사람에게만 보인다. */
function PopupTaste({ account, checked }: { account: Promise<Account>; checked?: boolean }) {
  if (use(account) !== 'on') return null
  return (
    <label><input type="checkbox" name="taste" value="popup" defaultChecked={checked} /><TasteDot taste="popup" /><span>{TASTE_NAMES.popup}</span></label>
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
  const panel = useRef<HTMLDivElement>(null)
  const near = Array.from({ length: NEAR_DAYS }, (_, i) => dayAfter(first, i))
  const day = !initial ? near[1] : near.includes(initial.date) ? initial.date : 'other'

  // 화면이 준비되기 전에 바꾼 동네와 날짜, 시각은 React가 모르므로 한 번 읽어 온다.
  useEffect(() => {
    if (initial) return
    const read = (name: string) => (form.current!.elements.namedItem(name) as HTMLInputElement | RadioNodeList).value
    const inRegion = AREAS.filter(({ region }) => region === read('region'))
    setArea(inRegion.find(({ id }) => id === read('area')) ?? inRegion[0])
    setPicked({ start: Number(read('start')), end: Number(read('end')) })
    setEarliest(earliestStart(pickedDate(form.current!), new Date()))
  }, [initial])

  // 만들기 버튼의 판은 알림이 나오면 높아진다. 잰 높이만큼 비워 두어 초점이 간 칸을 가리지 않게 한다.
  useEffect(() => {
    const root = document.documentElement.style
    const watch = new ResizeObserver(() => {
      const height = panel.current?.offsetHeight
      root.setProperty('--panel', height ? `${height}px` : '')
      // Enter로 만들면 초점은 쓰던 칸에 있고 판만 높아진다.
      form.current?.querySelector(':focus:not(.submit *)')?.scrollIntoView({ block: 'nearest' })
    })
    watch.observe(panel.current!)
    return () => { watch.disconnect(); root.removeProperty('--panel') }
  }, [])

  function changeDate() {
    setRefused('')
    setEarliest(earliestStart(pickedDate(form.current!), new Date()))
  }

  function changeArea(next: Area) {
    setArea(next)
    setEmptied(must.length > 0)
    setMust([])
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    // 날짜를 고른 뒤 시간이 흘렀을 수 있다. 시각이 바뀌면 보내지 않고 먼저 보여 준다.
    const date = pickedDate(event.currentTarget)
    const now = earliestStart(date, new Date())
    setEarliest(now)
    const why = now > LAST_START ? TOO_LATE : now > start ? '이미 지난 시각이라 시작 시각을 늦췄습니다. 확인하고 다시 눌러 주세요.' : ''
    setRefused(why)
    if (why) return
    onMake({
      areaId: area.id,
      date,
      start,
      end,
      tastes: data.getAll('taste') as Taste[],
      note: String(data.get('note')),
      ...(must.length > 0 && { must }),
    })
  }

  return (
    <>
      {/* 접힌 "다른 날"의 값이 틀려도 조용히 막히지 않게 검사는 서버에 맡긴다. */}
      <form ref={form} className="form" noValidate onSubmit={submit}>
        <div className="plate">
          <NextStation area={area} step={-1} onChange={changeArea} />
          <h1 ref={headingRef} tabIndex={-1}><span className="unseen">하루코스 </span><span>{area.name}</span></h1>
          <NextStation area={area} step={1} onChange={changeArea} />
        </div>
        <p className="lead">AI가 고른 곳을 여는 시각에 맞춰 잇습니다.</p>

        <AreaPicker area={area} onChange={changeArea} />
        <p className="hint" role="status">
          {area.radiusKm > WALKABLE_KM && `역에서 ${area.radiusKm}km까지 찾습니다. 대중교통으로 이동하는 곳이 있을 수 있습니다.${area.id === 'gasan' ? ' 카페가 적은 동네입니다.' : ''}`}
        </p>

        <fieldset className="when">
          <legend>언제 갈까요?</legend>
          <div className="near-days">
            {near.map((date, i) => (
              <label key={date}>
                <input type="radio" name="day" value={date} defaultChecked={date === day} onChange={changeDate} />
                <span><span>{i ? weekday(date)[0] : '오늘'}</span>{i > 0 && <span className="unseen">요일</span>}</span> <strong>{Number(date.slice(8))}<span className="unseen">일</span></strong>
              </label>
            ))}
            <label><input type="radio" name="day" value="other" defaultChecked={day === 'other'} onChange={changeDate} />다른 날</label>
          </div>
          <label className="field other-day">
            날짜
            <input type="date" name="date" min={first} max={last} defaultValue={initial?.date ?? dayAfter(first, NEAR_DAYS)} onChange={changeDate} />
          </label>
          <label className="time-field">
            <span>시작<span className="unseen">하는 시각</span></span>
            <select name="start" value={start} onChange={(event) => setPicked({ ...picked, start: Number(event.target.value) })}>
              {TIMES.filter((time) => time <= LAST_START && (tooLate || time >= earliest)).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
            </select>
          </label>
          <label className="time-field">
            <span>끝<span className="unseen">나는 시각</span></span>
            <select name="end" value={end} onChange={(event) => setPicked({ ...picked, end: Number(event.target.value) })}>
              {TIMES.filter((time) => time >= start + MIN_LENGTH && time <= start + MAX_LENGTH).map((time) => <option key={time} value={time}>{clock(time)}</option>)}
            </select>
          </label>
        </fieldset>
        <p className="hint" role="status">{tooLate && TOO_LATE}</p>

        <fieldset className="tastes">
          <legend>무엇을 좋아하세요?</legend>
          {TASTES.filter((taste) => taste !== 'popup').map((taste) => (
            <label key={taste}>
              <input type="checkbox" name="taste" value={taste} defaultChecked={(initial?.tastes ?? ['food', 'cafe']).includes(taste)} />
              <TasteDot taste={taste} /><span>{TASTE_NAMES[taste]}</span>
            </label>
          ))}
          <Suspense><PopupTaste account={account} checked={initial?.tastes.includes('popup')} /></Suspense>
        </fieldset>

        {/* 화면이 준비되기 전에 펼쳤으면 서버가 보낸 것과 다르다. */}
        <details className="details" open={!!(initial?.must?.length || initial?.note)} suppressHydrationWarning>
          <summary><strong>더 자세히</strong> <span className="hint">{`꼭 갈 곳${must.length ? ` ${must.length}곳` : ''}, 바라는 점`}</span></summary>
          <div>
            <MustPicker key={area.id} areaId={area.id} ids={must} onChange={(ids) => { setMust(ids); setEmptied(false) }} />
            <label className="field">
              바라는 점
              <input type="text" name="note" maxLength={MAX_NOTE} defaultValue={initial?.note} placeholder="조용한 곳 위주로" aria-describedby="note-hint" autoComplete="off" />
            </label>
            <p id="note-hint" className="hint">안 써도 됩니다. 개인정보를 쓰지 마세요. AI 개선에 쓰일 수 있습니다.</p>
          </div>
        </details>
        <p className="hint" role="status">{emptied && '동네가 바뀌어 꼭 갈 곳을 비웠습니다.'}</p>

        <div ref={panel} className="submit">
          <p role="alert" className="error">{refused || error}</p>
          <button
            type="button" className="sample" disabled={!ready} aria-disabled={!!pending}
            onClick={() => onSample(sampleRequest(area.id, near[1]))}
          >
            예시 보기
          </button>
          <button ref={makeButton} type="submit" className="make" disabled={!ready} aria-disabled={!!pending}>{`${area.name} 코스 만들기`}</button>
          {/* 브라우저 번역은 글을 다른 것으로 바꿔 끼운다. 바뀌는 글은 어디서나 한 요소에 하나만 두어야 React가 놓치지 않는다. */}
          <p role="status" className="hint">
            {pending === 'make' ? '코스를 만들고 있습니다. 1분 가까이 걸릴 수 있습니다.' : pending === 'sample' ? '예시 코스를 불러오고 있습니다.' : stopped && STOPPED}
          </p>
          {pending === 'make' && <Waiting returnTo={makeButton} onStop={onStop} />}
        </div>
      </form>
      <Preview area={area} date={near[1]} pending={!!pending} onOpen={onSample} />
    </>
  )
}
