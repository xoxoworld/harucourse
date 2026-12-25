import { expect, test } from '@playwright/test'
import { course, open, otherDay } from './course-fixture'
import { fakeMap } from './fake-map'

test('표지판의 이웃 동네로 옮겨 가고, 끝에서는 같은 권역의 반대쪽으로 돈다', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const next = page.getByRole('button', { name: /다음 동네$/ })
  const sign = page.getByRole('heading', { level: 1 })
  for (const name of ['건대', '상봉', '청량리', '성수']) {
    await next.press('Enter')
    await expect(sign).toHaveText(`하루코스 ${name}`)
    await expect(page.getByRole('radio', { name })).toBeChecked()
    await expect(next).toBeFocused()
  }
  await page.getByRole('button', { name: '청량리, 이전 동네' }).click()
  await expect(page.getByRole('button', { name: '청량리 코스 만들기' })).toBeVisible()
})

test('날짜는 오늘부터 나흘을 바로 고르고, 다른 날을 골라야 달력이 나온다', async ({ page }) => {
  await fakeMap(page)
  const sent: { date: string }[] = []
  await page.route('**/api/courses', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: course }) })
  await page.goto('/')
  const [date, days, make] = [page.getByLabel('날짜'), page.getByRole('group', { name: '언제 갈까요?' }).getByRole('radio'), page.getByRole('button', { name: '코스 만들기' })]
  const first = Date.parse((await date.getAttribute('min'))!)
  const after = (count: number) => new Date(first + count * 86_400_000).toISOString().slice(0, 10)
  await expect(days).toHaveCount(5)
  await expect(days.nth(1)).toBeChecked()
  await expect(date).toBeHidden()
  await days.nth(2).check()
  await make.click()
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(days.nth(2)).toBeChecked()
  await otherDay(page)
  await date.fill(after(9))
  await make.click()
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(date).toHaveValue(after(9))
  expect(sent.map((each) => each.date)).toEqual([after(2), after(9)])
})

test('로고와 만들기를 누르면 코스에서 조건으로 돌아가고, 메뉴에 지금 화면이 표시된다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: '메뉴' })
  for (const link of [page.getByRole('link', { name: '하루코스', exact: true }), menu.getByRole('link', { name: '만들기' })]) {
    await page.getByRole('button', { name: '코스 만들기' }).click()
    await expect(page.getByRole('list', { name: '일정' })).toBeVisible()
    await link.click()
    await expect(page.getByRole('heading', { name: '하루코스 성수' })).toBeFocused()
  }
  await expect(menu.locator('[aria-current]')).toHaveText('만들기')
  await menu.getByRole('link', { name: '내 코스' }).click()
  await expect(page).toHaveURL('/courses')
  await expect(menu.locator('[aria-current]')).toHaveText('내 코스')
})

test('새 탭으로 열거나 다른 화면에 다녀와도 보던 코스는 남는다', async ({ page, context }) => {
  await open(page)
  const menu = page.getByRole('navigation', { name: '메뉴' })
  const [make, plan] = [menu.getByRole('link', { name: '만들기' }), page.getByRole('list', { name: '일정' })]
  const tab = context.waitForEvent('page')
  await make.click({ modifiers: ['ControlOrMeta'] })
  await (await tab).close()
  await expect(plan).toBeVisible()
  await menu.getByRole('link', { name: '내 코스' }).click()
  await expect(page).toHaveURL('/courses')
  await make.click()
  await expect(plan).toBeVisible()
  await make.click()
  await expect(plan).toHaveCount(0)
})

test('첫 화면은 스크롤하지 않아도 더 자세히까지 보이고, 메뉴가 바닥글을 가리지 않는다', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const { bottom, cover } = await page.locator('.details').evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, cover: document.querySelector('.submit')!.getBoundingClientRect().top }))
  expect(bottom).toBeLessThanOrEqual(cover)
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  const [footer, menu] = [(await page.getByRole('contentinfo').boundingBox())!, (await page.getByRole('navigation', { name: '메뉴' }).boundingBox())!]
  expect(footer.y + footer.height).toBeLessThanOrEqual(menu.y + 1)
  // 눕힌 휴대폰에서는 메뉴가 화면에 붙지 않는다.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(page.getByRole('navigation', { name: '메뉴' })).toHaveCSS('position', 'static')
})

test('PC 첫 화면은 마지막에 고른 동네의 예시를 보여 주고, 길찾기는 부르지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await fakeMap(page)
  let routes = 0
  await page.route('**/api/courses/routes', (route) => { routes += 1; return route.fulfill({ json: { routes: [] } }) })
  // 먼저 고른 동네의 답이 가장 늦게 온다.
  await page.route('**/api/courses/sample/**', async (route) => {
    const late = route.request().url().includes('/konkuk/')
    if (late) await new Promise((done) => setTimeout(done, 800))
    await route.fulfill({ json: { ...course, source: 'sample', stops: course.stops.map((each, i) => ({ ...each, lat: each.lat + i * 0.01, ...(i === 1 && { hours: 'unknown' }), ...(late && { title: '늦게 온 곳' }) })) } }).catch(() => {})
  })
  await page.goto('/')
  const preview = page.getByRole('region', { name: '예시 코스' })
  await expect(preview.getByRole('heading', { name: '성수에서 보내는 하루, 예시' })).toBeVisible()
  await page.getByRole('radio', { name: '건대' }).check()
  await page.getByRole('radio', { name: '상봉' }).check()
  await expect(preview.getByRole('heading', { name: '상봉에서 보내는 하루, 예시' })).toBeVisible()
  await page.waitForTimeout(1_000)
  await expect(preview.getByRole('heading', { name: '상봉에서 보내는 하루, 예시' })).toBeVisible()
  await expect(preview.getByText('늦게 온 곳')).toHaveCount(0)
  await expect(preview.getByText('AI 없이 짠 코스입니다.')).toBeVisible()
  await expect(preview.getByText('영업시간을 확인하세요')).toHaveCount(1)
  await preview.getByRole('button', { name: '2번 성수연방' }).click()
  await expect(preview.locator('[data-selected="true"]')).toContainText('성수연방')
  expect(routes).toBe(0)
  await preview.getByRole('button', { name: '이 코스 자세히 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '상봉 하루코스' })).toBeFocused()
})

test('PC에서 첫 화면을 거쳐 가도 다른 화면의 폭은 그대로다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await fakeMap(page)
  await page.goto('/')
  await expect(page.getByRole('button', { name: '코스 만들기' })).toBeEnabled()
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '내 코스' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '내 코스' })).toBeVisible()
  // 떠난 화면은 숨은 채로 남아 있다.
  expect((await page.getByRole('main').boundingBox())!.width).toBeLessThanOrEqual(544)
})

test('PC에서 예시를 받지 못해도 코스를 만들 수 있고, 휴대폰에서는 예시를 받지 않는다', async ({ page }) => {
  await fakeMap(page)
  let asked = 0
  await page.route('**/api/courses/sample/**', (route) => { asked += 1; return route.abort() })
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await expect(page.getByRole('button', { name: '코스 만들기' })).toBeEnabled()
  expect(asked).toBe(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByText('예시 코스를 불러오지 못했습니다. 코스는 그대로 만들 수 있습니다.')).toBeVisible()
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(page.getByRole('list', { name: '일정' })).toBeVisible()
})

test('대비를 높이면 버튼에 테두리가 생기고, 고대비 테마에서도 고른 것과 노선이 보인다', async ({ page }) => {
  await page.goto('/')
  const sample = page.locator('.sample')
  await expect(sample).toHaveCSS('outline-style', 'none')
  await page.emulateMedia({ contrast: 'more' })
  await expect(sample).toHaveCSS('outline-style', 'solid')
  await page.emulateMedia({ contrast: null, forcedColors: 'active' })
  await expect(sample).toHaveCSS('outline-style', 'solid')
  const color = (css: string, pseudo?: string) => page.locator(css).first().evaluate((el, pseudo) => getComputedStyle(el, pseudo).backgroundColor, pseudo)
  for (const group of ['.near-days label', '.regions label', '.tastes label']) expect(await color(`${group}:has(:checked)`), group).not.toBe(await color(`${group}:not(:has(:checked))`))
  expect(await color('.station input:checked')).not.toBe(await color('.station input:not(:checked)'))
  expect(await color('.station', '::before')).not.toBe(await color('body'))
  // 테두리가 초점 표시를 덮지 않는다.
  await page.keyboard.press('Tab')
  await expect(page.locator('button:focus-visible, a:focus-visible, label:has(:focus-visible)').first()).toHaveCSS('outline-width', '3px')
})
