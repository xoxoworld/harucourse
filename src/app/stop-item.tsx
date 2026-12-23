import type { ReactNode, Ref } from 'react'
import { TASTE_NAMES } from '../lib/course-request'
import { clock, hoursLabel, kakaoPlaceUrl, kakaoRouteUrl, reasonText, travelText, untilText } from '../lib/course-text'
import type { PlannedStop } from '../server/plan-course'

type Props = { ref?: Ref<HTMLLIElement>; stop: PlannedStop; previous?: PlannedStop; number: number; last: boolean; selected: boolean; onSelect: () => void; children?: ReactNode }

export function StopItem({ ref, stop, previous, number, last, selected, onSelect, children }: Props) {
  const reason = reasonText(stop, { first: number === 1, last })
  return (
    <li ref={ref} className="stop" data-selected={selected}>
      {stop.travel && previous && (
        <a className="leg" href={kakaoRouteUrl(previous, stop, stop.travel.mode)} target="_blank" rel="noopener">
          {travelText(stop.travel)}, 길찾기
        </a>
      )}
      <button type="button" className="node" aria-pressed={selected} aria-label={`${number}번 ${stop.title}`} onClick={onSelect}>
        {number}
      </button>
      <div className="stop-body">
        <p className="time"><time>{clock(stop.start)}</time>부터 <time>{clock(stop.end)}</time>까지</p>
        <h2>{stop.title}</h2>
        <p className="facts">
          <span>{TASTE_NAMES[stop.taste]}</span>
          {stop.until && <span>{untilText(stop.until)}</span>}
          <span className={stop.hours === 'open' && stop.restKnown ? 'known' : 'unsure'}>{hoursLabel(stop)}</span>
        </p>
        {reason && <p>{reason}</p>}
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
        {children}
      </div>
    </li>
  )
}
