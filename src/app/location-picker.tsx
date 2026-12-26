'use client'

import { useEffect, useRef, useState } from 'react'
import { areaAt, AREAS, type Area } from '../lib/areas'
import { fromStation } from '../lib/course-text'
import type { Point } from '../lib/travel'
import { AreaPicker } from './area-picker'
import { loadSdk, type KakaoMap, type KakaoMaps, type Overlay } from './kakao-sdk'
import { MapFailed } from './map-failed'

const STEP_METERS = 50
const METERS_PER_DEGREE = 111_195
const MOVES = [['북쪽으로', 1, 0], ['남쪽으로', -1, 0], ['서쪽으로', 0, -1], ['동쪽으로', 0, 1]] as const

type Props = { value: Point | null; onChange: (point: Point | null) => void }

/** 지도를 누르거나 버튼으로 옮겨 위치를 정한다. 지도가 안 떠도 버튼과 글로 정할 수 있다. */
export function LocationPicker({ value, onChange }: Props) {
  const [area, setArea] = useState<Area>(() => (value && areaAt(value)) ?? AREAS[0])
  const [failed, setFailed] = useState(false)
  const [drawn, setDrawn] = useState<{ maps: KakaoMaps; map: KakaoMap; pin: Overlay } | null>(null)
  const section = useRef<HTMLElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const pick = useRef(onChange)
  useEffect(() => { pick.current = onChange })

  useEffect(() => {
    const el = box.current
    if (!el) return // 지도를 불러오지 못한 뒤에는 그릴 자리가 없다.
    let left = false
    loadSdk().then((maps) => {
      if (left) return
      const center = new maps.LatLng(area.lat, area.lng)
      const map = new maps.Map(el, { center, level: 4 })
      const content = document.createElement('div')
      content.className = 'pin-here'
      maps.event.addListener(map, 'click', ({ latLng }) => pick.current({ lat: latLng.getLat(), lng: latLng.getLng() }))
      setDrawn({ maps, map, pin: new maps.CustomOverlay({ position: center, content, yAnchor: 0.5 }) })
    }).catch(() => { if (!left) setFailed(true) })
    return () => {
      left = true
      setDrawn(null)
      el.replaceChildren()
    }
  }, [area, failed])

  useEffect(() => {
    if (!drawn) return
    const { maps, map, pin } = drawn
    if (!value) return pin.setMap(null)
    const position = new maps.LatLng(value.lat, value.lng)
    pin.setPosition(position)
    pin.setMap(map)
    map.panTo(position)
  }, [drawn, value])

  function move(north: number, east: number) {
    const { lat, lng } = value ?? area
    onChange({
      lat: lat + (north * STEP_METERS) / METERS_PER_DEGREE,
      lng: lng + (east * STEP_METERS) / (METERS_PER_DEGREE * Math.cos((area.lat * Math.PI) / 180)),
    })
  }

  return (
    <fieldset className="picker">
      <legend>위치</legend>
      <p className="hint">{`가까운 역을 고르고 지도를 누르세요. 역에서 ${area.radiusKm}km 안이면 ${area.name} 코스에 들어갑니다.`}</p>
      <AreaPicker area={area} onChange={(next) => { setArea(next); onChange(null) }} />
      {failed
        ? <MapFailed map={section} onLoad={() => setFailed(false)}>지도를 불러오지 못했습니다. “북쪽으로” 같은 방향 버튼으로 위치를 옮겨 주세요.</MapFailed>
        : <section ref={section} tabIndex={-1} aria-label="지도" className="map"><div ref={box} /></section>}
      <p className="where" role="status" tabIndex={-1}>{value ? fromStation(value) : '아직 고르지 않았습니다.'}</p>
      <p className="moves">
        {MOVES.map(([name, north, east]) => <button key={name} type="button" onClick={() => move(north, east)}>{name}</button>)}
      </p>
    </fieldset>
  )
}
