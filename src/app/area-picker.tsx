'use client'

import { AREAS, REGIONS, type Area } from '../lib/areas'

/** 서쪽 역부터 */
const inRegion = (region: Area['region']) => AREAS.filter((each) => each.region === region).sort((a, b) => a.lng - b.lng)

type Props = { area: Area; onChange: (area: Area) => void }

/** 역 이름 표지판의 양옆. 끝 역의 다음은 첫 역이라 누른 버튼이 사라지지 않는다. */
export function NextStation({ area, step, onChange }: Props & { step: -1 | 1 }) {
  const stations = inRegion(area.region)
  const next = stations.at((stations.indexOf(area) + step) % stations.length)!
  return (
    <button type="button" className="near" aria-label={`${next.name}, ${step < 0 ? '이전' : '다음'} 동네`} onClick={() => onChange(next)}>
      {step < 0 && <span aria-hidden="true">‹</span>}<span>{next.name}</span>{step > 0 && <span aria-hidden="true">›</span>}
    </button>
  )
}

/** 권역을 고르면 그 권역의 동네가 노선처럼 나오고, 네 역마다 꺾인다. */
export function AreaPicker({ area, onChange }: Props) {
  return (
    <>
      <fieldset className="regions">
        <legend className="unseen">권역</legend>
        {REGIONS.map((region) => (
          <label key={region}>
            <input type="radio" name="region" value={region} checked={region === area.region} onChange={() => onChange(AREAS.find((each) => each.region === region)!)} />
            <span>{region}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="line">
        <legend className="unseen">동네</legend>
        {inRegion(area.region).map((each) => (
          <label key={each.id} className="station">
            <input type="radio" name="area" value={each.id} checked={each.id === area.id} onChange={() => onChange(each)} />
            <span>{each.name}</span>
          </label>
        ))}
      </fieldset>
    </>
  )
}
