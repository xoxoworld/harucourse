import { expect, test, type Page, type Route } from '@playwright/test'
import { toEditPlace, type EditPlace } from '../src/lib/edit-course'
import type { CourseResult } from '../src/server/make-course'
import type { PlannedStop } from '../src/server/plan-course'
import { fakeMap } from './fake-map'

const stop = (placeId: string, title: string, start: number, extra: Partial<PlannedStop> = {}): PlannedStop => ({
  placeId, title, start, end: start + 60, address: '서울 성동구', taste: 'cafe', lat: 37.5446, lng: 127.0557,
  hoursText: '10:00~22:00', restText: '연중무휴', hours: 'open', restKnown: true, travel: { mode: 'walk', minutes: 0 }, reason: '', ...extra,
})
const course: CourseResult = {
  source: 'ai', notice: null, dropped: [],
  stops: [
    stop('1', '제주국수', 720, { travel: null, taste: 'food' }),
    stop('2', '성수연방', 780),
    stop('3', '이름이아주아주아주길어서한줄에들어가지않는카페본점성수낙낙플래그십스토어', 840),
  ],
}

async function open(page: Page, made: CourseResult = course) {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: made }))
  await page.goto('/')
  await page.getByRole('button', { name: '코스 만들기' }).click()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(made.stops.length)
  return items
}
const said = (page: Page) => page.locator('.said')

test('순서를 바꾸면 시각과 지도가 따라 바뀌고 초점이 남는다', async ({ page }) => {
  const items = await open(page)
  await expect(page.getByRole('button', { name: '제주국수 앞으로' })).toBeDisabled()
  await expect(items.nth(2).getByRole('button', { name: /뒤로$/ })).toBeDisabled()

  await page.getByRole('button', { name: '성수연방 뒤로' }).click()
  await expect(items.nth(2)).toContainText('성수연방')
  await expect(items.nth(2)).toContainText('14:00')
  await expect(page.getByRole('button', { name: '성수연방 앞으로' })).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '성수연방 앞으로' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(items.nth(0)).toContainText('12:00')
  await expect(page.getByRole('button', { name: '성수연방 뒤로' })).toBeFocused()
  await expect(said(page)).toHaveText('1번으로 옮김: 성수연방')
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button', { name: '1번 성수연방' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('옮기면 문 닫은 시각이 되는 곳은 옮기지 않고 이유를 말한다', async ({ page }) => {
  const items = await open(page, { ...course, stops: [{ ...course.stops[0], hoursText: '10:00~13:30' }, course.stops[1]] })
  await page.getByRole('button', { name: '제주국수 뒤로' }).click()
  await expect(said(page)).toHaveText('제주국수에 갈 수 없습니다. 그 시각에 영업하지 않습니다.')
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(items.nth(0)).toContainText('12:00')
})

const found: EditPlace = { ...toEditPlace(course.stops[1]), placeId: '9', title: '새 카페', lat: 37.5482, restText: null, stayMinutes: 60 }

test('한 곳만 다른 곳으로 바꾼다', async ({ page }) => {
  const items = await open(page)
  let sent: unknown
  await page.route('**/api/courses/alternatives', (route) => { sent = route.request().postDataJSON(); return route.fulfill({ json: { places: [found] } }) })
  await page.getByRole('button', { name: '성수연방 바꾸기' }).click()
  const option = page.getByRole('group', { name: '성수연방 대신 갈 곳' }).getByRole('button')
  await expect(option).toContainText('새 카페')
  await expect(option).toContainText('휴무일 미확인')
  await expect(option).toContainText('약 8분')
  expect(sent).toMatchObject({ start: 720, index: 1, places: [{ placeId: '1', stayMinutes: 60 }, { placeId: '2', stayMinutes: 60 }, { placeId: '3', stayMinutes: 60 }] })
  await option.click()
  await expect(items).toHaveCount(3)
  await expect(items.nth(1)).toContainText('새 카페')
  await expect(items.nth(1)).toContainText('13:08')
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(page.getByRole('button', { name: '새 카페 바꾸기' })).toBeFocused()
  await expect(option).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('바꿀 곳이 없거나 실패하면 이유를 말하고 코스는 그대로다', async ({ page }) => {
  const items = await open(page)
  const press = async (answer: Parameters<Route['fulfill']>[0] | null, text: string) => {
    await page.route('**/api/courses/alternatives', (route) => (answer ? route.fulfill(answer) : route.abort()))
    await page.getByRole('button', { name: '성수연방 바꾸기' }).click()
    await expect(said(page)).toHaveText(text)
    await expect(items.nth(1)).toContainText('성수연방')
    await page.unroute('**/api/courses/alternatives')
  }
  await press({ json: { places: [] } }, '이 자리에 맞는 다른 곳이 없습니다.')
  await press({ status: 429, json: { message: '오늘 다른 곳을 찾을 수 있는 횟수를 모두 썼습니다.' } }, '오늘 다른 곳을 찾을 수 있는 횟수를 모두 썼습니다.')
  await press(null, '연결을 확인하고 다시 눌러 주세요.')
})
