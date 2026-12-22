'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { AREAS } from '../lib/areas'
import type { Problem } from '../lib/course'
import { TASTE_NAMES, type CourseRequest } from '../lib/course-request'
import { clock, hoursLabel, kakaoPlaceUrl, kakaoRouteUrl } from '../lib/course-text'
import type { CourseResult } from '../server/make-course'
import { CourseMap } from './course-map'

const DROPPED: Partial<Record<Problem['reason'], string>> = {
  closed: '영업시간이 맞지 않아 뺀 곳',
  'too-late': '시간이 모자라 뺀 곳',
  'bad-stay': '머무는 시간이 맞지 않아 뺀 곳',
}

type Props = { request: CourseRequest; course: CourseResult; onBack: () => void }

export function CourseView({ request, course, onBack }: Props) {
  const { stops, dropped, notice } = course
  const [selected, setSelected] = useState<number | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => heading.current?.focus(), [])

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
                    {stop.travel.mode === 'walk' ? '걸어서' : '대중교통으로'} 약 {stop.travel.minutes}분, 길찾기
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
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {Object.entries(DROPPED).map(([reason, label]) => {
        const titles = dropped.filter((place) => place.reason === reason).map(({ title }) => title)
        return <Fragment key={reason}>{titles.length > 0 && <p className="notice">{label}: {titles.join(', ')}</p>}</Fragment>
      })}
    </article>
  )
}
