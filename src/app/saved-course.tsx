'use client'

import { useRef, useState, type ReactNode } from 'react'
import { clock, courseTitle, dayText, savedText } from '../lib/course-text'
import type { SavedView } from '../server/saved-courses'
import { CourseMap } from './course-map'
import { showStop, StopItem } from './stop-item'
import { useRide } from './use-ride'

/** 저장한 때의 코스를 그대로 보여 준다. 다시 계산하지 않는다. */
export function SavedCourse({ course, children }: { course: Omit<SavedView, 'id' | 'shareId'>; children?: ReactNode }) {
  const { areaId, date, start, end, stops, updatedAt } = course
  const [selected, setSelected] = useState<number | null>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  const list = useRef<HTMLOListElement>(null)
  const hold = useRide(list, setSelected)
  return (
    <article className="course">
      <header className="result-head">
        <h1 className="sign">{courseTitle(areaId)}</h1>
        <p>{dayText(date)}, {clock(start)}부터 {clock(end)}까지</p>
      </header>
      <p className="notice">{savedText(updatedAt)}</p>
      <div className="course-body">
        <CourseMap stops={stops} selected={selected} onSelect={(index) => { hold(); setSelected(index); showStop(items.current[index]) }} />
        <div className="plan">
          <ol ref={list} className="stops" aria-label="일정">
            {stops.map((stop, i) => (
              <StopItem key={stop.placeId} ref={(el) => { items.current[i] = el }} stop={stop} previous={stops[i - 1]} number={i + 1} last={i === stops.length - 1} selected={selected === i} onSelect={() => { hold(); setSelected(i) }} />
            ))}
          </ol>
          {children}
        </div>
      </div>
    </article>
  )
}
