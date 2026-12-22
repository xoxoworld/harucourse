'use client'

import { Fragment, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AREAS } from '../lib/areas'
import { signInWithGoogle } from '../lib/auth-client'
import type { Problem } from '../lib/course'
import { TASTE_NAMES, type CourseRequest } from '../lib/course-request'
import { keepDraft, takeDraft } from '../lib/course-draft'
import { cannotVisit, clock, hoursLabel, kakaoPlaceUrl, kakaoRouteUrl } from '../lib/course-text'
import { move, reschedule, toEditPlace, type EditPlace } from '../lib/edit-course'
import type { Travel } from '../lib/travel'
import type { CourseResult } from '../server/make-course'
import type { PlannedCourse, PlannedStop } from '../server/plan-course'
import { CourseMap } from './course-map'
import { SaveCourse, type Account } from './save-course'

const DROPPED: Partial<Record<Problem['reason'], string>> = {
  closed: '영업시간이 맞지 않아 뺀 곳',
  'too-late': '시간이 모자라 뺀 곳',
  'bad-stay': '머무는 시간이 맞지 않아 뺀 곳',
}

const travelText = ({ mode, minutes }: Travel) => `${mode === 'walk' ? '걸어서' : '대중교통으로'} 약 ${minutes}분`

/** focus()만으로는 붙어 있는 지도나 알림 뒤에 가려질 수 있다. 여백은 CSS의 scroll-margin이 정한다. */
function focusOn(button: HTMLButtonElement) {
  button.focus({ preventScroll: true })
  button.scrollIntoView({ block: 'nearest' })
}

const NOT_SIGNED_IN = '로그인하지 않아 저장하지 않았습니다.'

type Props = {
  request: CourseRequest
  course: CourseResult
  account: Promise<Account>
  /** 로그인하러 다녀온 코스. saving이면 바로 저장한다. */
  resumed?: { start: number; saving: boolean }
  onBack: () => void
}

export function CourseView({ request, course: first, account, resumed, onBack }: Props) {
  // 다시 짜면 새로 받은 코스로 바뀐다.
  const [course, setCourse] = useState<Omit<CourseResult, 'source'>>(first)
  const { dropped, notice } = course
  const [stops, setStops] = useState(course.stops)
  // 고칠 때마다 첫 장소의 시작이 늦어지지 않게, 받은 코스의 시작 시각을 기준으로 삼는다.
  const [start, setStart] = useState(resumed?.start ?? first.stops[0]?.start ?? request.start)
  const [said, setSaid] = useState(resumed && !resumed.saving ? NOT_SIGNED_IN : '')
  const [selected, setSelected] = useState<number | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => heading.current?.focus(), [])

  const [options, setOptions] = useState<{ index: number; places: EditPlace[] } | null>(null)
  const [pinned, setPinned] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<{ id: string; stops: PlannedStop[] } | null>(null)
  const [signedOut, setSignedOut] = useState(false)
  // 화면이 다시 그려지기 전에 또 눌러도 한 번만 보낸다.
  const busy = useRef(false)

  /** 갈 수 있을 때만 바꾼다. */
  function apply(places: EditPlace[], done: string) {
    const result = reschedule({ date: request.date, start, end: request.end }, places)
    // 바뀐 자리의 버튼으로 초점을 옮길 수 있게 바로 그린다.
    flushSync(() => {
      setSaid(result.ok ? done : cannotVisit(result.title, result.reason))
      if (result.ok) {
        setStops(result.stops)
        setSelected(null)
        setOptions(null)
      }
    })
    return result.ok
  }

  function moveStop(index: number, by: -1 | 1) {
    if (busy.current) return
    if (!apply(move(stops.map(toEditPlace), index, by), `${index + by + 1}번으로 옮김: ${stops[index].title}`)) return
    const [earlier, later] = items.current[index + by]!.querySelectorAll<HTMLButtonElement>('.move')
    const [same, other] = by < 0 ? [earlier, later] : [later, earlier]
    focusOn(same.disabled ? other : same)
  }

  async function ask<T>(path: string, body: object, waiting: string, onFail?: (status: number) => void): Promise<T | null> {
    if (busy.current) return null
    busy.current = true
    setPending(true)
    setSaid(waiting)
    try {
      const response = await fetch(path, { method: 'POST', body: JSON.stringify({ request, ...body }) })
      const answer = await response.json()
      setSaid(response.ok ? '' : answer.message)
      if (!response.ok) onFail?.(response.status)
      return response.ok ? answer : null
    } catch {
      setSaid('연결을 확인하고 다시 눌러 주세요.')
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
    if (!busy.current && apply(stops.map(toEditPlace).with(index, place), `${index + 1}번을 바꿈: ${place.title}`)) {
      focusOn(items.current[index]!.querySelector<HTMLButtonElement>('.swap')!)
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
    const kept = stops.filter(({ placeId }) => pinned.includes(placeId))
    const made = await ask<PlannedCourse>('/api/courses/remake', {
      keep: kept.map(({ placeId, start, end }) => ({ placeId, stayMinutes: end - start })),
      avoid: stops.filter((stop) => !kept.includes(stop)).map(({ placeId }) => placeId),
    }, '다시 짜고 있습니다. 1분 넘게 걸릴 수도 있습니다.')
    if (!made) return
    setCourse({ ...made, notice: null })
    setStops(made.stops)
    setStart(made.stops[0].start)
    setSelected(null)
    setOptions(null)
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
    setSaved({ id: kept.id, stops })
    setSaid('저장했습니다.')
  }

  const resume = useEffectEvent(() => { if (resumed?.saving) save() })
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 로그인하고 돌아온 화면이 뜨면 바로 저장한다
  useEffect(() => resume(), [])

  async function signInAndSave() {
    if (busy.current) return
    const storage = () => window.sessionStorage
    if (!keepDraft(storage, { request, start, course: { ...first, ...course, stops } }, Date.now())) {
      return setSaid('이 브라우저에서는 로그인한 뒤 코스를 다시 만들어야 합니다.')
    }
    const failed = await signInWithGoogle('/?login=done', '/?login=failed')
    if (!failed) return
    takeDraft(storage, Date.now())
    setSaid(failed)
  }

  /** 그 자리에 넣었을 때의 영업 표시와 이동 시간 */
  function preview(index: number, place: EditPlace) {
    const result = reschedule({ date: request.date, start, end: request.end }, stops.map(toEditPlace).with(index, place))
    if (!result.ok) return null
    const { travel, ...stop } = result.stops[index]
    return [hoursLabel(stop), travel && `앞 장소에서 ${travelText(travel)}`].filter(Boolean).join(', ')
  }

  const area = AREAS.find(({ id }) => id === request.areaId)!
  const day = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(request.date))

  return (
    <article>
      <header className="result-head">
        <h1 ref={heading} tabIndex={-1} className="sign">{area.name} 하루코스</h1>
        <p>{day}, {clock(request.start)}부터 {clock(request.end)}까지</p>
        <button type="button" className="back" onClick={onBack}>조건 바꾸기</button>
      </header>
      {notice && <p className="notice">{notice}</p>}

      {stops.length > 0 && (
        <>
          <CourseMap
            stops={stops}
            selected={selected}
            onSelect={(index) => {
              setSelected(index)
              items.current[index]?.scrollIntoView({ block: 'nearest' })
            }}
          />
          <ol className="stops" aria-label="일정">
            {stops.map((stop, i) => (
              <li key={stop.placeId} ref={(el) => { items.current[i] = el }} className="stop" data-selected={selected === i}>
                {stop.travel && (
                  <a className="leg" href={kakaoRouteUrl(stops[i - 1], stop, stop.travel.mode)} target="_blank" rel="noopener">
                    {travelText(stop.travel)}, 길찾기
                  </a>
                )}
                <button type="button" className="node" aria-pressed={selected === i} aria-label={`${i + 1}번 ${stop.title}`} onClick={() => setSelected(i)}>
                  {i + 1}
                </button>
                <div className="stop-body">
                  <p className="time"><time>{clock(stop.start)}</time>부터 <time>{clock(stop.end)}</time>까지</p>
                  <h2>{stop.title}</h2>
                  <p className="facts">
                    <span>{TASTE_NAMES[stop.taste]}</span>
                    <span className={stop.hours === 'open' && stop.restKnown ? 'known' : 'unsure'}>{hoursLabel(stop)}</span>
                  </p>
                  {stop.reason && <p>{stop.reason}</p>}
                  {(stop.hoursText || stop.restText) && (
                    <details>
                      <summary>영업시간 안내</summary>
                      {stop.hoursText && <p className="source">{stop.hoursText}</p>}
                      {stop.restText && <p className="source">휴무일: {stop.restText}</p>}
                    </details>
                  )}
                  <p className="address">
                    {stop.address} <a href={kakaoPlaceUrl(stop)} target="_blank" rel="noopener" aria-label={`${stop.title} 카카오맵에서 보기`}>카카오맵에서 보기</a>
                  </p>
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
                </div>
              </li>
            ))}
          </ol>
          <div className="remake">
            <button type="button" className="make" aria-disabled={pending || allPinned} onClick={remake}>
              {pinned.length ? '고정한 곳만 두고 다시 짜기' : '모두 다시 짜기'}
            </button>
            <p className="hint">
              {allPinned ? '모두 고정했습니다. 바꿀 곳의 고정을 풀어 주세요.' : '하루 5번 중 1번을 씁니다. 고정한 곳도 시각은 바뀔 수 있습니다.'}
            </p>
          </div>
        </>
      )}

      {stops.length > 0 && (
        <Suspense>
          <SaveCourse
            account={account} signedOut={signedOut} savedId={saved?.id ?? null} changed={saved?.stops !== stops} pending={pending}
            onSave={save} onSignIn={signInAndSave}
          />
        </Suspense>
      )}

      {Object.entries(DROPPED).map(([reason, label]) => {
        const titles = dropped.filter((place) => place.reason === reason).map(({ title }) => title)
        return <Fragment key={reason}>{titles.length > 0 && <p className="notice">{label}: {titles.join(', ')}</p>}</Fragment>
      })}
      <p className="said" role="status">{said}</p>
    </article>
  )
}
