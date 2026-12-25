import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Area } from '../lib/areas'
import { sampleRequest, sampleUrl, type CourseRequest } from '../lib/course-request'
import { clock, dayText, hoursLabel, isOpen } from '../lib/course-text'
import type { CourseResult } from '../server/make-course'
import { CourseMap } from './course-map'
import { loadSdk } from './kakao-sdk'
import { PhotoCredit, SmallPhoto } from './stop-item'

/** globals.css에서 두 줄로 나누는 너비와 같다. */
const WIDE = '(min-width: 60rem)'
const watchWidth = (run: () => void) => {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', run)
  return () => query.removeEventListener('change', run)
}
/** 길찾기 한도를 아끼려고 여기서는 직선으로만 잇는다. */
const NO_ROUTES = {}

type Shown = { area: Area; request: CourseRequest; course: CourseResult | null }

/** 넓은 화면의 오른쪽. 고른 동네의 예시 코스를 보여 준다. 휴대폰에서는 받지도 않는다. */
export function Preview({ area, date, pending, onOpen }: { area: Area; date: string; pending: boolean; onOpen: (request: CourseRequest) => void }) {
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => false)
  const [shown, setShown] = useState<Shown | null>(null)
  const [selected, setSelected] = useState<number | null>(null)

  useEffect(() => {
    if (!wide) return
    // 예시가 오는 동안 지도도 받아 둔다. 실패는 지도를 그릴 때 알린다.
    loadSdk().catch(() => {})
    const left = new AbortController()
    const request = sampleRequest(area.id, date)
    // 동네를 빠르게 바꾸면 앞의 것은 버린다.
    const show = (course: CourseResult | null) => {
      if (left.signal.aborted) return
      setShown({ area, request, course })
      setSelected(null)
    }
    fetch(sampleUrl(request), { signal: left.signal }).then((response) => (response.ok ? response.json() : null)).then(show, () => show(null))
    return () => left.abort()
  }, [wide, area, date])

  const stops = shown?.course?.stops ?? []
  return (
    <section className="preview" aria-label="예시 코스">
      {wide && !stops.length && <p className="hint" role="status">{!shown ? '예시 코스를 불러오고 있습니다.' : shown.course?.notice ?? '예시 코스를 불러오지 못했습니다. 코스는 그대로 만들 수 있습니다.'}</p>}
      {wide && shown && stops.length > 0 && (
        <>
          <CourseMap stops={stops} routes={NO_ROUTES} selected={selected} onSelect={setSelected} />
          <div className="preview-day">
            <h2>{`${shown.area.name}에서 보내는 하루, 예시`}</h2>
            <button type="button" aria-disabled={pending} onClick={() => onOpen(shown.request)}>이 코스 자세히 보기</button>
            <p className="hint">{`${dayText(shown.request.date)}, ${clock(shown.request.start)}부터 ${clock(shown.request.end)}까지 AI 없이 짠 코스입니다.`}</p>
            <ol>
              {stops.map((stop, i) => (
                <li key={stop.placeId} data-selected={i === selected}>
                  <SmallPhoto key={stop.photo?.url} stop={stop} />
                  <time>{clock(stop.start)}</time>
                  <strong>{stop.title}</strong>
                  {!isOpen(stop) && <span className="unsure">{hoursLabel(stop)}</span>}
                </li>
              ))}
            </ol>
            <PhotoCredit stops={stops} />
          </div>
        </>
      )}
    </section>
  )
}
