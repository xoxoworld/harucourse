import type { Page } from '@playwright/test'

/** 카카오맵 SDK 중 우리가 쓰는 부분만 흉내 낸다. 지도를 누르면 window.fakePoint 자리를 누른 것으로 친다. window.fakeScale은 1도의 픽셀 수다. */
export const FAKE_SDK = `
  class LatLng { constructor(lat, lng) { this.lat = lat; this.lng = lng } getLat() { return this.lat } getLng() { return this.lng } }
  window.kakao = { maps: {
    event: { addListener: (map, type, run) => map.el.addEventListener(type, () => run(type === 'click' ? { latLng: new LatLng(window.fakePoint.lat, window.fakePoint.lng) } : undefined)) },
    load: (ready) => ready(), LatLng,
    LatLngBounds: class { extend() {} },
    Map: class { constructor(el) { this.el = el } setBounds() {} panTo() {} setCenter() {} relayout() {} getProjection() { const scale = window.fakeScale ?? 100000; return { containerPointFromCoords: ({ lat, lng }) => ({ x: lng * scale, y: lat * scale }) } } },
    Polyline: class { setMap() {} setPath(path) { window.fakePath = path.map(({ lat, lng }) => [lat, lng]) } },
    CustomOverlay: class { constructor({ content, map }) { this.content = content; map?.el.append(content) } setPosition() {} setMap(map) { map ? map.el.append(this.content) : this.content.remove() } },
  } }`

export const fakeMap = (page: Page) => page.route('**://dapi.kakao.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE_SDK }))
