import { expect, test, type Route } from '@playwright/test'
import { toEditPlace, type EditPlace } from '../src/lib/edit-course'
import { course, open, said, stop } from './course-fixture'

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
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button', { name: '1·2·3번 성수연방, 제주국수' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('옮기면 문 닫은 시각이 되는 곳은 옮기지 않고 이유를 말한다', async ({ page }) => {
  const items = await open(page, { ...course, stops: [{ ...course.stops[0], hoursText: '10:00~13:30' }, course.stops[1]] })
  await page.getByRole('button', { name: '제주국수 뒤로' }).click()
  await expect(said(page)).toHaveText('제주국수에 갈 수 없습니다. 그 시각에 영업하지 않습니다.')
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(items.nth(0)).toContainText('12:00')
})

test('순서를 바꿔 맞지 않게 된 이유는 숨기고, 되돌리면 다시 보인다', async ({ page }) => {
  const items = await open(page, { ...course, stops: [course.stops[0], { ...course.stops[1], reason: '일정을 마무리하기 좋습니다.' }] })
  await expect(items.nth(1)).toContainText('일정을 마무리하기 좋습니다.')
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(items.nth(0)).not.toContainText('마무리')
  await page.getByRole('button', { name: '성수연방 뒤로' }).click()
  await expect(items.nth(1)).toContainText('일정을 마무리하기 좋습니다.')
})

const found: EditPlace = { ...toEditPlace(course.stops[1]), placeId: '9', title: '새 카페', lat: 37.5482, restText: null, stayMinutes: 60 }

test('한 곳만 다른 곳으로 바꾼다', async ({ page }) => {
  const items = await open(page)
  let sent: unknown
  await page.route('**/api/courses/alternatives', (route) => { sent = route.request().postDataJSON(); return route.fulfill({ json: { places: [found] } }) })
  await page.getByRole('button', { name: '성수연방 바꾸기' }).click()
  const option = page.getByRole('group', { name: '성수연방 대신 갈 곳' }).getByRole('button')
  await expect(option).toContainText('새 카페')
  await expect(option).toContainText('쉬는 날을 확인하세요')
  await expect(option).toContainText('약 9분')
  expect(sent).toMatchObject({ start: 720, index: 1, places: [{ placeId: '1', stayMinutes: 60 }, { placeId: '2', stayMinutes: 60 }, { placeId: '3', stayMinutes: 60 }] })
  await option.click()
  await expect(items).toHaveCount(3)
  await expect(items.nth(1)).toContainText('새 카페')
  await expect(items.nth(1)).toContainText('13:10')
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

const remade = { dropped: [], stops: [{ ...stop('8', '새 식당', 720), travel: null }, stop('2', '성수연방', 780)] }

test('고정한 곳만 두고 다시 짠다', async ({ page }) => {
  const items = await open(page, { ...course, source: 'sample', notice: '예시 코스를 보여 드립니다.', dropped: [{ title: '뚝섬미술관', reason: 'closed' }] })
  let count = 0
  let sent: unknown
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/courses/remake', async (route) => { count += 1; sent = route.request().postDataJSON(); await held; await route.fulfill({ json: remade }) })

  await expect(page.getByRole('button', { name: '모두 다시 짜기' })).toBeVisible()
  await expect(page.getByText('하루 5번 중 1번을 씁니다')).toBeVisible()
  const pin = page.getByRole('button', { name: '성수연방 고정' })
  await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '성수연방 바꾸기' })).toHaveCount(0)

  await page.getByRole('button', { name: '고정한 곳만 두고 다시 짜기' }).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
  await expect(said(page)).toContainText('다시 짜고 있습니다')
  await expect(page.getByRole('button', { name: '성수연방 뒤로' })).toBeDisabled()
  await expect(pin).toBeDisabled()
  await page.getByRole('button', { name: '성수연방 뒤로' }).click({ force: true })
  await expect(items.nth(1)).toContainText('성수연방')
  release()

  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('새 식당')
  await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeFocused()
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('예시 코스를 보여 드립니다.')).toHaveCount(0)
  await expect(page.getByText('뚝섬미술관')).toHaveCount(0)
  expect(count).toBe(1)
  expect(sent).toMatchObject({ keep: [{ placeId: '2', stayMinutes: 60 }], avoid: ['1', '3'] })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('모두 고정하면 다시 짤 수 없다고 말하고, 실패하면 코스와 고정이 그대로다', async ({ page }) => {
  const items = await open(page)
  await page.route('**/api/courses/remake', (route) => route.fulfill({ status: 409, json: { message: '지금은 AI로 만들 수 없어 지금 코스를 그대로 둡니다.' } }))
  const pins = page.getByRole('button', { name: /고정$/ })
  await expect(pins).toHaveCount(3)
  for (const pin of await pins.all()) await pin.click()
  await expect(page.getByRole('button', { name: '고정한 곳만 두고 다시 짜기' })).toBeDisabled()
  await expect(page.getByText('모두 고정했습니다. 바꿀 곳의 고정을 풀어 주세요.')).toBeVisible()
  await pins.nth(2).click()
  await page.getByRole('button', { name: '고정한 곳만 두고 다시 짜기' }).click()
  await expect(said(page)).toHaveText('지금은 AI로 만들 수 없어 지금 코스를 그대로 둡니다.')
  await expect(items).toHaveCount(3)
  await expect(pins.nth(0)).toHaveAttribute('aria-pressed', 'true')
})

test('다시 짜는 중에 조건으로 돌아가면 늦게 온 답을 버린다', async ({ page }) => {
  const items = await open(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/courses/remake', async (route) => { await held; await route.fulfill({ json: remade }) })
  await page.getByRole('button', { name: '모두 다시 짜기' }).click()
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(items).toHaveCount(3)
  const answered = page.waitForResponse('**/api/courses/remake')
  release()
  await answered
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(items).toHaveCount(3)
})

test('고치는 버튼은 한 줄이고, 옮긴 뒤 초점이 간 버튼은 지도와 알림에 가리지 않는다', async ({ page }) => {
  await open(page)
  const tops = await page.locator('.edit').first().getByRole('button').evaluateAll((buttons) => buttons.map((el) => el.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(1)
  for (const name of ['제주국수 뒤로', '제주국수 뒤로', '제주국수 앞으로', '제주국수 앞으로']) {
    await page.getByRole('button', { name }).click()
    const shown = () => page.evaluate(() => {
      const { left, top, bottom } = document.activeElement!.getBoundingClientRect()
      return [top + 2, bottom - 2].every((y) => document.elementFromPoint(left + 10, y) === document.activeElement)
    })
    await expect.poll(shown).toBe(true)
  }
})

test('다시 짜다 그만두면 코스가 그대로고, 또 짤 수 있다', async ({ page }) => {
  const items = await open(page)
  await page.route('**/api/courses/remake', () => {})
  const again = page.getByRole('button', { name: '모두 다시 짜기' })
  const stop = page.getByRole('button', { name: '그만두기' })
  await expect(stop).toHaveCount(0)
  await again.click()
  await stop.click()
  await expect(said(page)).toHaveText('그만두었습니다. 오늘 만들 수 있는 횟수는 줄었을 수 있습니다.')
  await expect(again).toBeFocused()
  await expect(stop).toHaveCount(0)
  await expect(items).toHaveCount(3)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/courses/remake', async (route) => { await held; await route.fulfill({ status: 409, json: { message: '그대로 둡니다.' } }) })
  await again.click()
  await stop.focus()
  release()
  await expect(said(page)).toHaveText('그대로 둡니다.')
  await expect(stop).toHaveCount(0)
  await expect(again).toBeFocused()
})

test('다시 짜기를 시작하면 펼친 후보를 닫는다', async ({ page }) => {
  await open(page)
  await page.route('**/api/courses/alternatives', (route) => route.fulfill({ json: { places: [found] } }))
  await page.route('**/api/courses/remake', () => {})
  await page.getByRole('button', { name: '성수연방 바꾸기' }).click()
  await expect(page.getByRole('group', { name: '성수연방 대신 갈 곳' })).toBeVisible()
  await page.getByRole('button', { name: '모두 다시 짜기' }).click()
  await expect(said(page)).toContainText('다시 짜고 있습니다')
  await expect(page.getByRole('group', { name: '성수연방 대신 갈 곳' })).toHaveCount(0)
})

test('고친 것을 마지막부터 차례로 되돌리고, 돌아온 자리로 데려간다', async ({ page }) => {
  const items = await open(page)
  await page.route('**/api/courses/alternatives', (route) => route.fulfill({ json: { places: [found] } }))
  const back = page.getByRole('button', { name: /되돌리기$/ })
  await expect(back).toHaveCount(0)
  await page.getByRole('button', { name: '제주국수 뒤로' }).click()
  await page.getByRole('button', { name: '제주국수 바꾸기' }).click()
  await page.getByRole('group', { name: '제주국수 대신 갈 곳' }).getByRole('button').click()
  await expect(items.nth(1)).toContainText('새 카페')
  await page.getByRole('button', { name: '새 카페 고정' }).click()
  await expect(back).toHaveText('바꾸기 되돌리기')
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await back.click()
  await expect(said(page)).toHaveText('바꾸기를 되돌렸습니다.')
  await expect(items.nth(1)).toContainText('제주국수')
  await expect(items.nth(1).locator('summary')).toBeFocused()
  // 고정한 곳이 사라졌으므로 고정도 풀린다.
  await expect(page.getByRole('button', { name: '모두 다시 짜기' })).toBeVisible()

  await expect(back).toHaveText('옮기기 되돌리기')
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(items.nth(0)).toContainText('12:00')
  await expect(items.nth(0).locator('summary')).toBeFocused()
  await expect(back).toHaveCount(0)
})

test('다시 짠 코스가 마음에 안 들면 전 코스로 돌아가고, 짜는 동안에는 되돌리기가 없다', async ({ page }) => {
  const items = await open(page, { ...course, dropped: [{ title: '뚝섬미술관', reason: 'closed' }] })
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  const later = { ...remade, stops: [{ ...remade.stops[0], start: 780, end: 840 }, stop('2', '성수연방', 840)] }
  await page.route('**/api/courses/remake', async (route) => { await held; await route.fulfill({ json: later }) })
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await page.getByRole('button', { name: '모두 다시 짜기' }).click()
  const back = page.getByRole('button', { name: /되돌리기$/ })
  await expect(said(page)).toContainText('다시 짜고 있습니다')
  await expect(back).toHaveCount(0)
  release()
  await expect(items).toHaveCount(2)
  await expect(page.getByText('뚝섬미술관')).toHaveCount(0)

  await expect(back).toHaveText('다시 짜기 되돌리기')
  await back.click()
  await expect(said(page)).toHaveText('다시 짜기를 되돌렸습니다.')
  await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeFocused()
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(page.getByText('뚝섬미술관')).toBeVisible()
  // 시작 시각도 돌아와, 고쳐도 13:00이 아니라 12:00부터 잇는다.
  await items.locator('details').evaluateAll((all: HTMLDetailsElement[]) => all.forEach((el) => { el.open = true }))
  await page.getByRole('button', { name: '성수연방 뒤로' }).click()
  await expect(items.nth(0)).toContainText('제주국수')
  await expect(items.nth(0)).toContainText('12:00')
})

test('Tab으로 옮겨 다녀도 초점이 지도와 알림에 가리지 않는다', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: '성수연방 뒤로' }).click()
  const covered: string[] = []
  for (const key of [...Array(12).fill('Tab'), ...Array(26).fill('Shift+Tab')]) {
    await page.keyboard.press(key)
    const hidden = await page.evaluate(() => {
      const el = document.activeElement!
      if (!el.closest('.stops, .remake')) return ''
      const { left, top, bottom } = el.getBoundingClientRect()
      return [top + 4, bottom - 4].every((y) => el.contains(document.elementFromPoint(left + 12, y))) ? '' : el.getAttribute('aria-label') ?? el.textContent
    })
    if (hidden) covered.push(`${key} ${hidden}`)
  }
  expect(covered).toEqual([])
})
