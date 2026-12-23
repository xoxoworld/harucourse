import { expect, test } from 'vitest'
import { isInAppBrowser } from './auth-client'

const phone = 'Mozilla/5.0 (Linux; Android 15; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0 Mobile Safari/537.36'
test.each([' KAKAOTALK 25.11.0', ' Instagram 400.0', ' [FBAN/FB4A;FBAV/500.0]', ' NAVER(inapp; search; 2000)', ' Line/15.0', ' Barcelona 400.0', ' DaumApps/8.0', ' (Linux; Android 15; SM-S931N Build/AP3A; wv)'])('앱 안의 브라우저: %s', (app) => {
  expect(isInAppBrowser(phone + app)).toBe(true)
})
test('보통 브라우저', () => {
  expect(isInAppBrowser(phone)).toBe(false)
  expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1')).toBe(false)
})
