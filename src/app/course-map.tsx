'use client'

import { useEffect, useRef, useState } from 'react'
import { groupPins, pinName, pinText } from '../lib/group-pins'
import { legKey, type Routes } from '../lib/real-course'
import type { PlannedStop } from '../server/plan-course'
import { loadSdk, type KakaoMap, type Overlay } from './kakao-sdk'
import { MapFailed } from './map-failed'

const LINE_COLOR = '#c4005a'
/** .node의 지름. 글자를 키우면 핀도 커진다. */
const PIN_REM = 2.5

type Props = { stops: PlannedStop[]; routes: Routes; selected: number | null; onSelect: (index: number) => void }

export function CourseMap({ stops, routes, selected, onSelect }: Props) {
  const section = useRef<HTMLElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drawn = useRef<{ map: KakaoMap; draw: (routes: Routes) => void; show: (selected: number | null) => void; mark: (selected: number | null) => void } | null>(null)
  const latest = useRef({ selected, routes, onSelect })
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [pressed, setPressed] = useState<number | null>(null)
  // 스크롤로 다시 지나갈 때는 알리지 않는다.
  if (pressed !== null && pressed !== selected) setPressed(null)

  useEffect(() => { latest.current = { selected, routes, onSelect } })

  useEffect(() => {
    const el = box.current
    if (!el) return // 지도를 불러오지 못한 뒤에는 그릴 자리가 없다.
    let left = false
    // 휴대폰을 눕히거나 창을 넓히면 새 크기에 맞춘다. 처음 지켜볼 때도 한 번 불리므로 고른 곳을 잃지 않게 한다.
    const resized = new ResizeObserver(() => { drawn.current?.map.relayout(); drawn.current?.show(latest.current.selected) })
    loadSdk().then((maps) => {
      if (left) return
      const positions = stops.map(({ lat, lng }) => new maps.LatLng(lat, lng))
      const map = new maps.Map(el, { center: positions[0], level: 4 })
      const bounds = new maps.LatLngBounds()
      positions.forEach((position) => bounds.extend(position))
      const show = (chosen: number | null) => {
        if (chosen === null) map.setBounds(bounds)
        else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) map.setCenter(positions[chosen])
        else map.panTo(positions[chosen])
      }
      show(null)
      const line = new maps.Polyline({ map, path: positions, strokeWeight: 5, strokeColor: LINE_COLOR, strokeOpacity: 0.9 })
      // 길을 모르는 구간은 직선으로 남는다. 길의 앞뒤를 장소와 이어 끊겨 보이지 않게 한다.
      const draw = (found: Routes) => line.setPath(stops.flatMap((stop, i) => [
        ...(i ? found[legKey(stops[i - 1], stop)]?.path ?? [] : []).map(({ lat, lng }) => new maps.LatLng(lat, lng)),
        positions[i],
      ]))
      draw(latest.current.routes)
      let pins: { group: number[]; button: HTMLButtonElement; overlay: Overlay }[] = []
      const mark = (chosen: number | null) => pins.forEach(({ group, button }) => button.setAttribute('aria-pressed', String(chosen !== null && group.includes(chosen))))
      // 겹치는 핀은 하나로 묶고, 누를 때마다 묶인 다음 장소를 고른다.
      const drawPins = () => {
        pins.forEach(({ overlay }) => overlay.setMap(null))
        const projection = map.getProjection()
        const size = PIN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize)
        pins = groupPins(positions.map((position) => projection.containerPointFromCoords(position)), size).map((group) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'node'
          button.textContent = pinText(group)
          button.setAttribute('aria-label', pinName(group, stops.map(({ title }) => title)))
          button.onclick = () => {
            const { selected: now, onSelect: select } = latest.current
            const next = group[(now === null ? 0 : group.indexOf(now) + 1) % group.length]
            setPressed(next)
            select(next)
          }
          const overlay = new maps.CustomOverlay({ map, position: positions[group[0]], content: button, clickable: true })
          return { group, button, overlay }
        })
        mark(latest.current.selected)
      }
      drawPins()
      maps.event.addListener(map, 'zoom_changed', drawPins)
      drawn.current = { map, draw, show, mark }
      resized.observe(el)
      setReady(true)
    }).catch(() => { if (!left) setFailed(true) })
    return () => {
      left = true
      resized.disconnect()
      drawn.current = null
      el.replaceChildren()
    }
  }, [stops, failed])

  useEffect(() => {
    if (!drawn.current) return
    drawn.current.mark(selected)
    drawn.current.show(selected)
  }, [selected, ready])

  useEffect(() => drawn.current?.draw(routes), [routes])

  if (failed) return <MapFailed map={section} onLoad={() => setFailed(false)}>지도를 불러오지 못했습니다. 위치는 자세한 일정의 카카오맵 링크로 볼 수 있습니다.</MapFailed>
  return (
    <section ref={section} tabIndex={-1} aria-label="지도" className="map">
      {!ready && <p className="map-wait">지도를 불러오고 있습니다.</p>}
      <div ref={box} />
      {/* 묶인 핀은 이름이 그대로라, 눌러서 고른 장소를 따로 알린다. */}
      <p className="unseen" role="status">{selected !== null && selected === pressed && `${selected + 1}번 ${stops[selected].title}`}</p>
    </section>
  )
}
