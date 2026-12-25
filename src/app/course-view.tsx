'use client'

import { Fragment, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Problem } from '../lib/course'
import type { CourseRequest } from '../lib/course-request'
import { openCourse, type Draft } from '../lib/course-draft'
import { cannotVisit, hoursLabel, openText, travelText } from '../lib/course-text'
import { move, reschedule, toEditPlace, type EditPlace } from '../lib/edit-course'
import { routeNote, withRoutes } from '../lib/real-course'
import type { CourseResult } from '../server/make-course'
import type { PlannedCourse, PlannedStop } from '../server/plan-course'
import { CourseHead } from './course-head'
import { CourseMap } from './course-map'
import { SaveCourse, type Account } from './save-course'
import { PhotoCredit, StopItem } from './stop-item'
import { Today } from './today'
import { useRide } from './use-ride'
import { useRoutes } from './use-routes'
import { useGoogleSignIn } from './use-google-sign-in'
import { STOPPED, Waiting } from './waiting'

const DROPPED: Partial<Record<Problem['reason'], string>> = {
  closed: '영업시간이 맞지 않아 뺀 곳',
  'too-late': '시간이 모자라 뺀 곳',
  'bad-stay': '머무는 시간이 맞지 않아 뺀 곳',
}

/** focus()만으로는 붙어 있는 지도나 알림 뒤에 가려질 수 있다. 여백은 CSS의 scroll-margin과 scroll-padding이 정한다. */
function focusOn(target: HTMLElement) {
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'nearest' })
}

const NOT_SIGNED_IN = '로그인하지 않아 저장하지 않았습니다.'

/** 로그인하러 다녀온 코스. login이 done이면 바로 저장한다. 위쪽 버튼으로 로그인했으면 null이다. */
export type Resumed = Pick<Draft, 'start' | 'saved'> & { login: string | null }

type Version = { course: Omit<CourseResult, 'source'>; stops: PlannedStop[]; start: number }

type Props = {
  request: CourseRequest
  course: CourseResult
  account: Promise<Account>
  resumed?: Resumed
  onBack: () => void
}

export function CourseView({ request, course: first, account, resumed, onBack }: Props) {
  // 다시 짜면 새로 받은 코스로 바뀐다.
  const [course, setCourse] = useState<Version['course']>(first)
  const { dropped, notice } = course
  // 어림값으로 짠 코스다. 고치기와 저장은 이것으로 하고, 실제 길은 화면에만 보탠다.
  const [stops, setStops] = useState(course.stops)
  const routes = useRoutes(stops)
  const shown = withRoutes(stops, request, routes)
  const note = routeNote(shown)
  // 고칠 때마다 첫 장소의 시작이 늦어지지 않게, 받은 코스의 시작 시각을 기준으로 삼는다.
  const [start, setStart] = useState(resumed?.start ?? first.stops[0]?.start ?? request.start)
  const [madeAt] = useState(() => Date.now())
  const [said, setSaid] = useState(resumed?.login === 'failed' ? NOT_SIGNED_IN : '')
  const [selected, setSelected] = useState<number | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  const list = useRef<HTMLOListElement>(null)
  const go = useRide(list, selected, setSelected)
  useEffect(() => heading.current?.focus(), [])

  const [options, setOptions] = useState<{ index: number; places: EditPlace[] } | null>(null)
  // 꼭 갈 곳은 고정해 둔다. 아니면 "모두 다시 짜기"가 지금 코스의 곳을 피하면서 꼭 갈 곳부터 뺀다.
  const [pinned, setPinned] = useState(() => first.stops.map(({ placeId }) => placeId).filter((id) => request.must?.includes(id)))
  // 고치기 전의 코스들. 맨 뒤부터 되돌린다. index는 고친 자리이고, 다시 짜기에는 없다.
  const [past, setPast] = useState<(Version & { name: string; index?: number })[]>([])
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<{ id: string; stops: PlannedStop[] | null } | null>(
    resumed?.saved ? { id: resumed.saved.id, stops: resumed.saved.changed ? null : first.stops } : null,
  )
  const changed = saved?.stops !== stops
  const savedLink = useRef<HTMLAnchorElement>(null)
  const [signedOut, setSignedOut] = useState(false)
  // 화면이 다시 그려지기 전에 또 눌러도 한 번만 보낸다.
  const busy = useRef(false)
  const remaking = useRef<AbortController>(null)
  const remakeButton = useRef<HTMLButtonElement>(null)
  const [waiting, setWaiting] = useState(false)

  /** 고른 번호와 펼친 후보는 앞 코스의 것이라 함께 지운다. */
  function show(next: Version) {
    setCourse(next.course)
    setStops(next.stops)
    setStart(next.start)
    setSelected(null)
    setOptions(null)
  }

  /** 갈 수 있을 때만 바꾼다. */
  function apply(name: string, index: number, places: EditPlace[], done: string) {
    const result = reschedule({ date: request.date, start, end: request.end }, places)
    // 바뀐 자리의 버튼으로 초점을 옮길 수 있게 바로 그린다.
    flushSync(() => {
      setSaid(result.ok ? done : cannotVisit(result.title, result.reason))
      if (result.ok) {
        setPast([...past, { name, index, course, stops, start }])
        show({ course, stops: result.stops, start })
      }
    })
    return result.ok
  }

  function undo() {
    if (busy.current) return
    const last = past.at(-1)!
    flushSync(() => {
      setPast(past.slice(0, -1))
      show(last)
      // 되돌리면 없어지는 곳은 고정도 푼다.
      setPinned(pinned.filter((id) => last.stops.some(({ placeId }) => placeId === id)))
      setSaid(`${last.name}를 되돌렸습니다.`)
    })
    if (last.index === undefined) heading.current?.focus()
    else focusOn(items.current[last.index]!.querySelector('summary')!)
  }

  function moveStop(index: number, by: -1 | 1) {
    if (busy.current) return
    if (!apply('옮기기', index, move(stops.map(toEditPlace), index, by), `${index + by + 1}번으로 옮김: ${stops[index].title}`)) return
    const [earlier, later] = items.current[index + by]!.querySelectorAll<HTMLButtonElement>('.move')
    const [same, other] = by < 0 ? [earlier, later] : [later, earlier]
    focusOn(same.disabled ? other : same)
  }

  async function ask<T>(path: string, body: object, doing: string, onFail?: (status: number) => void, signal?: AbortSignal): Promise<T | null> {
    if (busy.current) return null
    busy.current = true
    setPending(true)
    setSaid(doing)
    try {
      const response = await fetch(path, { method: 'POST', body: JSON.stringify({ request, ...body }), signal })
      const answer = await response.json()
      setSaid(response.ok ? '' : answer.message)
      if (!response.ok) onFail?.(response.status)
      return response.ok ? answer : null
    } catch {
      setSaid(signal?.aborted ? STOPPED : '연결을 확인하고 다시 눌러 주세요.')
      return null
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  async function findOthers(index: number) {
    if (busy.current) return
    if (options?.index === index) return setOptions(null)
    setOptions(null)
    const places = stops.map(toEditPlace)
    const found = await ask<{ places: EditPlace[] }>('/api/courses/alternatives', {
      start, index, places: places.map(({ placeId, stayMinutes }) => ({ placeId, stayMinutes })),
    }, '다른 곳을 찾고 있습니다.')
    if (!found) return
    if (found.places.length) setOptions({ index, places: found.places })
    else setSaid('이 자리에 맞는 다른 곳이 없습니다.')
  }

  function swap(index: number, place: EditPlace) {
    if (!busy.current && apply('바꾸기', index, stops.map(toEditPlace).with(index, place), `${index + 1}번을 바꿈: ${place.title}`)) {
      const item = items.current[index]!
      item.querySelector('details')!.open = true
      focusOn(item.querySelector<HTMLButtonElement>('.swap')!)
    }
  }

  function togglePin(placeId: string) {
    if (busy.current) return
    setOptions(null)
    setPinned(pinned.includes(placeId) ? pinned.filter((id) => id !== placeId) : [...pinned, placeId])
  }

  const allPinned = pinned.length === stops.length
  async function remake() {
    if (busy.current || allPinned) return
    setOptions(null)
    remaking.current = new AbortController()
    setWaiting(true)
    const kept = stops.filter(({ placeId }) => pinned.includes(placeId))
    const made = await ask<PlannedCourse>('/api/courses/remake', {
      keep: kept.map(({ placeId, start, end }) => ({ placeId, stayMinutes: end - start })),
      avoid: stops.filter((stop) => !kept.includes(stop)).map(({ placeId }) => placeId),
    }, '다시 짜고 있습니다. 1분 넘게 걸릴 수도 있습니다.', undefined, remaking.current.signal)
    setWaiting(false)
    if (!made) return
    setPast([...past, { name: '다시 짜기', course, stops, start }])
    show({ course: { ...made, notice: null }, stops: made.stops, start: made.stops[0].start })
    setSaid('다시 짰습니다.')
    heading.current?.focus()
  }

  async function save() {
    const kept = await ask<{ id: string }>('/api/saved', {
      id: saved?.id, start, places: stops.map(toEditPlace).map(({ placeId, stayMinutes }) => ({ placeId, stayMinutes })),
    }, '저장하고 있습니다.', (status) => {
      if (status === 401) setSignedOut(true)
      if (status === 404) setSaved(null)
    })
    if (!kept) return
    // 누른 버튼이 사라지므로 초점을 옆의 링크로 옮긴다. 로그인하고 저절로 저장됐으면 그대로 둔다.
    const pressed = document.activeElement?.closest('.save')
    flushSync(() => {
      setSaved({ id: kept.id, stops })
      setSaid('저장했습니다.')
    })
    if (pressed) savedLink.current?.focus()
  }

  // 다른 화면에 갔다가 뒤로 오면 effect가 다시 돈다. 저장은 처음 한 번만 한다.
  const mustSave = useRef(resumed?.login === 'done')
  const resume = useEffectEvent(() => {
    if (!mustSave.current) return
    mustSave.current = false
    save()
  })
  useEffect(() => resume(), [])

  useEffect(() => {
    openCourse.current = { request, start, course: { ...first, ...course, stops }, saved: saved && { id: saved.id, changed } }
    return () => { openCourse.current = null }
  })

  const signIn = useGoogleSignIn(setSaid)
  function signInAndSave() {
    if (!busy.current) signIn('/?login=done', '/?login=failed')
  }

  /** 그 자리에 넣었을 때의 영업 표시와 이동 시간 */
  function preview(index: number, place: EditPlace) {
    const result = reschedule({ date: request.date, start, end: request.end }, stops.map(toEditPlace).with(index, place))
    if (!result.ok) return null
    const { travel, ...stop } = result.stops[index]
    return [hoursLabel(stop), travel && `앞 장소에서 ${travelText(travel)}`].filter(Boolean).join(', ')
  }

  return (
    <article className="course">
      <CourseHead ref={heading} areaId={request.areaId} date={request.date} start={request.start} end={request.end}>
        <div className="tools">
          <button type="button" onClick={onBack}>조건 바꾸기</button>
          {stops.length > 0 && (
            <>
              {/* 하루 횟수를 쓰는 일이라 바로 하지 않고, 안내가 있는 버튼으로 데려간다. */}
              <button type="button" onClick={() => focusOn(remakeButton.current!)}>다시 짜기</button>
              <Suspense>
                <SaveCourse
                  account={account} signedOut={signedOut} savedId={saved?.id ?? null} changed={changed} pending={pending} linkRef={savedLink}
                  onSave={save} onSignIn={signInAndSave}
                />
              </Suspense>
            </>
          )}
        </div>
      </CourseHead>
      <Today date={request.date} stops={shown.stops} now={madeAt} />
      {notice && <p className="notice">{notice}</p>}

      {stops.length > 0 && (
        <div className="course-body">
          <CourseMap
            stops={stops}
            routes={routes}
            selected={selected}
            onSelect={go}
          />
          <div className="plan">
            <p className="open">{openText(shown.stops)}</p>
            <ol ref={list} className="stops" aria-label="일정">
              {shown.stops.map((stop, i) => (
                <StopItem
                  key={stop.placeId} ref={(el) => { items.current[i] = el }}
                  stop={stop} previous={shown.stops[i - 1]} number={i + 1} last={i === stops.length - 1} selected={selected === i} pinned={pinned.includes(stop.placeId)} onSelect={() => go(i)}
                >
                  <p className="edit">
                    <button type="button" className="move" disabled={i === 0} aria-disabled={pending} aria-label={`${stop.title} 앞으로`} onClick={() => moveStop(i, -1)}>앞으로</button>
                    <button type="button" className="move" disabled={i === stops.length - 1} aria-disabled={pending} aria-label={`${stop.title} 뒤로`} onClick={() => moveStop(i, 1)}>뒤로</button>
                    <button type="button" className="pin" aria-disabled={pending} aria-pressed={pinned.includes(stop.placeId)} aria-label={`${stop.title} 고정`} onClick={() => togglePin(stop.placeId)}>고정</button>
                    {!pinned.includes(stop.placeId) && <button type="button" className="swap" aria-disabled={pending} aria-expanded={options?.index === i} aria-label={`${stop.title} 바꾸기`} onClick={() => findOthers(i)}>바꾸기</button>}
                  </p>
                  {options?.index === i && (
                    <div role="group" aria-label={`${stop.title} 대신 갈 곳`} className="options">
                      {options.places.map((place) => (
                        <button key={place.placeId} type="button" onClick={() => swap(i, place)}>
                          <strong>{place.title}</strong> <span>{preview(i, place)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </StopItem>
              ))}
            </ol>
            <PhotoCredit stops={stops} />
            <p className="hint"><span>{note.basis}</span> <span role="status">{note.change}</span></p>
            <div className="remake">
              <button ref={remakeButton} type="button" aria-disabled={pending || allPinned} onClick={remake}>
                {pinned.length ? '고정한 곳만 두고 다시 짜기' : '모두 다시 짜기'}
              </button>
              <p className="hint">
                {allPinned ? '모두 고정했습니다. 바꿀 곳의 고정을 풀어 주세요.' : '하루 5번 중 1번을 씁니다. 고정한 곳도 시각은 바뀔 수 있습니다.'}
              </p>
              {waiting && <Waiting returnTo={remakeButton} onStop={() => remaking.current?.abort()} />}
            </div>
          </div>
        </div>
      )}

      {Object.entries(DROPPED).map(([reason, label]) => {
        const titles = dropped.filter((place) => place.reason === reason).map(({ title }) => title)
        return <Fragment key={reason}>{titles.length > 0 && <p className="notice">{`${label}: ${titles.join(', ')}`}</p>}</Fragment>
      })}
      <div className="said">
        <p role="status">{said}</p>
        {past.length > 0 && !pending && <button type="button" onClick={undo}>{`${past.at(-1)!.name} 되돌리기`}</button>}
      </div>
    </article>
  )
}
