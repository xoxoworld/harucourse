import type { Page } from '@playwright/test'

/** 카카오맵 SDK 중 우리가 쓰는 부분만 흉내 낸다. */
export const FAKE_SDK = `
  class LatLng { constructor(lat, lng) { this.lat = lat; this.lng = lng } }
  window.kakao = { maps: {
    load: (ready) => ready(), LatLng,
    LatLngBounds: class { extend() {} },
    Map: class { constructor(el) { this.el = el } setBounds() {} panTo() {} relayout() {} },
    Polyline: class { setMap() {} },
    CustomOverlay: class { constructor({ content, map }) { map.el.append(content) } setMap() {} },
  } }`

export const fakeMap = (page: Page) => page.route('**://dapi.kakao.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE_SDK }))
