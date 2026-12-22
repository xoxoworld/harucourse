'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlannedStop } from '../server/plan-course'

type LatLng = object
type KakaoMap = { setBounds(bounds: object): void; panTo(position: LatLng): void }
type KakaoMaps = {
  load(ready: () => void): void
  LatLng: new (lat: number, lng: number) => LatLng
  LatLngBounds: new () => { extend(position: LatLng): void }
  Map: new (el: HTMLElement, options: { center: LatLng; level: number }) => KakaoMap
  Polyline: new (options: { map: KakaoMap; path: LatLng[]; strokeWeight: number; strokeColor: string; strokeOpacity: number }) => object
  CustomOverlay: new (options: { map: KakaoMap; position: LatLng; content: HTMLElement; clickable: boolean }) => object
}
declare global {
  interface Window { kakao?: { maps: KakaoMaps } }
}

const LINE_COLOR = '#c4005a'
const TIMEOUT_MS = 10_000

let sdk: Promise<KakaoMaps> | null = null
function loadSdk() {
  sdk ??= new Promise<KakaoMaps>((resolve, reject) => {
    const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY
    if (!key) throw new Error('카카오 지도 키가 없습니다')
    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false`
    script.onload = () => window.kakao!.maps.load(() => resolve(window.kakao!.maps))
    script.onerror = () => reject(new Error('카카오 지도를 불러오지 못했습니다'))
    // SDK가 나머지 파일을 받다 멈추면 아무 신호도 오지 않는다.
    setTimeout(() => reject(new Error('카카오 지도가 늦습니다')), TIMEOUT_MS)
    document.head.append(script)
  }).catch((error) => {
    sdk = null
    throw error
  })
  return sdk
}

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
