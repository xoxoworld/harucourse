import type { ReactNode, Ref } from 'react'
import { AREAS, type Area } from '../lib/areas'
import { clock, dayText } from '../lib/course-text'

type Props = { ref?: Ref<HTMLHeadingElement>; areaId: Area['id']; date: string; start: number; end: number; children?: ReactNode }

/** 만든 코스와 저장·공유한 코스의 머리. 첫 화면의 표지판과 같은 모양이다. */
export function CourseHead({ ref, areaId, date, start, end, children }: Props) {
  return (
    <header className="result-head">
      <div className="plate made">
        <h1 ref={ref} tabIndex={-1}>{AREAS.find(({ id }) => id === areaId)!.name}<span className="unseen"> 하루코스</span></h1>
        <p>{dayText(date)}<br />{clock(start)}부터 {clock(end)}까지</p>
      </div>
      {children}
    </header>
  )
}
