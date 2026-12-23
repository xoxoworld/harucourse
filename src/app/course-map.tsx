'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlannedStop } from '../server/plan-course'
import { loadSdk, type KakaoMap, type LatLng } from './kakao-sdk'

const LINE_COLOR = '#c4005a'

type Props = { stops: PlannedStop[]; selected: number | null; onSelect: (index: number) => void }

export function CourseMap({ stops, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const drawn = useRef<{ map: KakaoMap; positions: LatLng[]; pins: HTMLButtonElement[] } | null>(null)
  const select = useRef(onSelect)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => { select.current = onSelect })

  useEffect(() => {
    let left = false
    const el = box.current!
    loadSdk().then((maps) => {
      if (left) return
      const positions = stops.map(({ lat, lng }) => new maps.LatLng(lat, lng))
      const map = new maps.Map(el, { center: positions[0], level: 4 })
      const bounds = new maps.LatLngBounds()
      positions.forEach((position) => bounds.extend(position))
      map.setBounds(bounds)
      new maps.Polyline({ map, path: positions, strokeWeight: 5, strokeColor: LINE_COLOR, strokeOpacity: 0.9 })
      const pins = stops.map((stop, i) => {
        const pin = document.createElement('button')
        pin.type = 'button'
        pin.className = 'node'
        pin.textContent = String(i + 1)
        pin.setAttribute('aria-label', `${i + 1}번 ${stop.title}`)
        pin.setAttribute('aria-pressed', 'false')
        pin.onclick = () => select.current(i)
        new maps.CustomOverlay({ map, position: positions[i], content: pin, clickable: true })
        return pin
      })
      drawn.current = { map, positions, pins }
      setReady(true)
    }).catch(() => { if (!left) setFailed(true) })
    return () => {
      left = true
      drawn.current = null
      el.replaceChildren()
    }
  }, [stops])

  useEffect(() => {
    if (!drawn.current) return
    drawn.current.pins.forEach((pin, i) => pin.setAttribute('aria-pressed', String(i === selected)))
    if (selected !== null) drawn.current.map.panTo(drawn.current.positions[selected])
  }, [selected, ready])

  if (failed) return <p className="notice" role="status">지도를 불러오지 못했습니다. 일정의 카카오맵 링크로 위치를 볼 수 있습니다.</p>
  return <section aria-label="지도" className="map"><div ref={box} /></section>
}
