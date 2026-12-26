export type LatLng = { getLat(): number; getLng(): number }
export type KakaoMap = {
  setBounds(bounds: object): void
  panTo(position: LatLng): void
  setCenter(position: LatLng): void
  relayout(): void
  getProjection(): { containerPointFromCoords(position: LatLng): { x: number; y: number } }
}
export type Overlay = { setMap(map: KakaoMap | null): void; setPosition(position: LatLng): void }
export type KakaoMaps = {
  load(ready: () => void): void
  event: {
    addListener(map: KakaoMap, type: 'click', run: (event: { latLng: LatLng }) => void): void
    addListener(map: KakaoMap, type: 'zoom_changed', run: () => void): void
  }
  LatLng: new (lat: number, lng: number) => LatLng
  LatLngBounds: new () => { extend(position: LatLng): void }
  Map: new (el: HTMLElement, options: { center: LatLng; level: number }) => KakaoMap
  Polyline: new (options: { map: KakaoMap; path: LatLng[]; strokeWeight: number; strokeColor: string; strokeOpacity: number }) => { setPath(path: LatLng[]): void }
  CustomOverlay: new (options: { map?: KakaoMap; position: LatLng; content: HTMLElement; clickable?: boolean; yAnchor?: number }) => Overlay
}
declare global {
  interface Window { kakao?: { maps: KakaoMaps }; daum?: object }
}

const TIMEOUT_MS = 10_000

let sdk: Promise<KakaoMaps> | null = null
export function loadSdk() {
  sdk ??= new Promise<KakaoMaps>((resolve, reject) => {
    const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY
    if (!key) throw new Error('카카오 지도 키가 없습니다')
    // 나머지 파일을 받다 멈춘 SDK가 남아 있으면 다시 넣어도 이어 받지 않는다. SDK는 두 이름으로 자기를 찾는다.
    delete window.kakao
    delete window.daum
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
