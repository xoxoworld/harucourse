import { expect, test } from '@playwright/test'
import { course, otherDay } from './course-fixture'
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

test('첫 화면은 스크롤하지 않아도 더 자세히까지 보이고, 메뉴가 바닥글을 가리지 않는다', async ({ page }) => {
  await page.goto('/')
  const { bottom, cover } = await page.locator('.details').evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, cover: document.querySelector('.submit')!.getBoundingClientRect().top }))
  expect(bottom).toBeLessThanOrEqual(cover)
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  const [footer, menu] = [(await page.getByRole('contentinfo').boundingBox())!, (await page.getByRole('navigation', { name: '메뉴' }).boundingBox())!]
  expect(footer.y + footer.height).toBeLessThanOrEqual(menu.y + 1)
  // 눕힌 휴대폰에서는 메뉴가 화면에 붙지 않는다.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(page.getByRole('navigation', { name: '메뉴' })).toHaveCSS('position', 'static')
})
