'use client'

import { AREAS, REGIONS, type Area } from '../lib/areas'

/** 권역을 고르면 그 권역의 동네가 노선처럼 서쪽 역부터 나오고, 세 역마다 꺾인다. */
export function AreaPicker({ area, onChange }: { area: Area; onChange: (area: Area) => void }) {
  const inRegion = (region: Area['region']) => AREAS.filter((each) => each.region === region)
  return (
    <>
      <fieldset className="regions">
        <legend>권역</legend>
        {REGIONS.map((region) => (
          <label key={region}>
            <input type="radio" name="region" value={region} checked={region === area.region} onChange={() => onChange(inRegion(region)[0])} />
            <span>{region}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="line">
        <legend>동네</legend>
        {inRegion(area.region).sort((a, b) => a.lng - b.lng).map((each) => (
          <label key={each.id} className="station">
            <input type="radio" name="area" value={each.id} checked={each.id === area.id} onChange={() => onChange(each)} />
            <span>{each.name}</span>
          </label>
        ))}
      </fieldset>
    </>
  )
}
