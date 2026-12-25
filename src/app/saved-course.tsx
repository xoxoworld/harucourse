'use client'

import { useRef, useState, type ReactNode } from 'react'
import { openText, savedText } from '../lib/course-text'
import { routeNote, withRoutes } from '../lib/real-course'
import type { SavedView } from '../server/saved-courses'
import { CourseHead } from './course-head'
import { CourseMap } from './course-map'
import { PhotoCredit, StopItem } from './stop-item'
import { Today } from './today'
import { useRide } from './use-ride'
import { useRoutes } from './use-routes'

/** 저장한 때의 코스를 보여 준다. 실제 길로 가면 늦을 때만 시각을 다시 맞춘다. */
export function SavedCourse({ course, now, children }: { course: Omit<SavedView, 'id' | 'shareId'>; now: number; children?: ReactNode }) {
  const { areaId, date, start, end, updatedAt } = course
  // 공유를 켜고 끄면 같은 내용이 새로 온다. 내용이 같으면 그대로 두어 지도를 다시 그리지 않는다.
  const [stops, setStops] = useState(course.stops)
  if (JSON.stringify(stops) !== JSON.stringify(course.stops)) setStops(course.stops)
  const [selected, setSelected] = useState<number | null>(null)
  const routes = useRoutes(stops)
  const shown = withRoutes(stops, { date, end }, routes)
  const note = routeNote(shown)
  const list = useRef<HTMLOListElement>(null)
  const go = useRide(list, selected, setSelected)
  return (
    <article className="course">
      <CourseHead areaId={areaId} date={date} start={start} end={end} />
      <Today date={date} stops={shown.stops} now={now} />
      <div className="course-body">
        <CourseMap stops={stops} routes={routes} selected={selected} onSelect={go} />
        <div className="plan">
          <p className="open">{openText(shown.stops)}</p>
          <p className="hint">{savedText(updatedAt)}</p>
          <ol ref={list} className="stops" aria-label="일정">
            {shown.stops.map((stop, i) => (
              <StopItem key={stop.placeId} stop={stop} previous={shown.stops[i - 1]} number={i + 1} last={i === stops.length - 1} selected={selected === i} onSelect={() => go(i)} />
            ))}
          </ol>
          <PhotoCredit stops={stops} />
          <p className="hint"><span>{note.basis}</span> <span role="status">{note.change}</span></p>
          {children}
        </div>
      </div>
    </article>
  )
}
