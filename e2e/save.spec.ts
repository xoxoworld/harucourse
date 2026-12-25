import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../test/setup/auth'
import { course, open, openLogin, openMore, otherDay, said } from './course-fixture'
import { fakeMap } from './fake-map'

const id = '0b8f7c1e-4a55-4c1b-9d7e-2f6f0c0a1b2c'
const save = (page: Page) => page.locator('.save').getByRole('button')

async function fakeSave(page: Page, status = 200, json: object = { id }) {
  const sent: { id?: string; places: { placeId: string }[] }[] = []
  await page.route('**/api/saved', async (route) => { sent.push(route.request().postDataJSON()); await route.fulfill({ status, json }) })
  return sent
}
/** 구글 대신 바로 돌아온다. */
async function fakeGoogle(page: Page, result: 'done' | 'failed', before = async () => {}) {
  await page.route('**/api/auth/sign-in/social', async (route) => {
    const body = route.request().postDataJSON()
    await before()
    await route.fulfill({ json: { url: `http://localhost:3100${result === 'done' ? body.callbackURL : `${body.errorCallbackURL}${body.errorCallbackURL.includes('?') ? '&' : '?'}error=access_denied`}`, redirect: true } })
  })
}

test('한 번만 저장하고, 고친 뒤에는 같은 코스를 바꾼다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  const sent = await fakeSave(page)
  await open(page)
  await expect(save(page)).toHaveText('이 코스 저장')
  await save(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
  await expect(said(page)).toHaveText('저장했습니다.')
  await expect(page.getByRole('link', { name: '내 코스에서 보기' })).toHaveAttribute('href', `/courses/${id}`)
  await expect(save(page)).toHaveCount(0)
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await expect(save(page)).toHaveText('바뀐 코스 저장')
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  expect(sent).toHaveLength(2)
  expect(sent[0].id).toBeUndefined()
  expect(sent[1]).toMatchObject({ id, start: 720 })
  expect(sent[1].places.map(({ placeId }) => placeId)).toEqual(['2', '1', '3'])
  expect(Object.keys(sent[1].places[0]).toSorted()).toEqual(['placeId', 'stayMinutes'])
  // 고쳤다가 저장한 모습으로 되돌리면 다시 저장할 것이 없다.
  await page.getByRole('button', { name: '성수연방 뒤로' }).click()
  await expect(save(page)).toHaveText('바뀐 코스 저장')
  await page.getByRole('button', { name: '옮기기 되돌리기' }).click()
  await expect(save(page)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('로그인하고 돌아오면 고친 순서 그대로 한 번만 저장된다', async ({ page, context }) => {
  const sent = await fakeSave(page)
  await fakeGoogle(page, 'done', async () => context.addCookies((await signIn()).cookies))
  const items = await open(page)
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await expect(save(page)).toHaveText('로그인하고 저장')
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(page).toHaveURL('/')
  expect(sent.map(({ places }) => places.map(({ placeId }) => placeId))).toEqual([['2', '1', '3']])
  await page.reload()
  await expect(page.getByRole('link', { name: '내 코스에서 보기' })).toBeVisible()
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(save(page)).toHaveCount(0)
  expect(sent).toHaveLength(1)
})

test('구글에서 취소하거나 뒤로 와도 코스가 남고 저장하지 않는다', async ({ page }) => {
  const sent = await fakeSave(page)
  await fakeGoogle(page, 'failed')
  const items = await open(page)
  await save(page).click()
  await expect(said(page)).toHaveText('로그인하지 않아 저장하지 않았습니다.')
  await expect(items).toHaveCount(3)
  await expect(page).toHaveURL('/')

  await page.unroute('**/api/auth/sign-in/social')
  await page.route('**/api/auth/sign-in/social', (route) => route.fulfill({ json: { url: 'https://accounts.google.com/x', redirect: true } }))
  await page.route('https://accounts.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '구글' }))
  await save(page).click()
  await expect(page).toHaveURL(/accounts\.google\.com/)
  await page.goBack()
  await expect(items).toHaveCount(3)
  expect(sent).toHaveLength(0)
})

test('그사이 로그아웃됐으면 다시 로그인하게 하고, 지운 코스는 새로 저장한다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  const items = await open(page)
  await fakeSave(page)
  await save(page).click()
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await page.unroute('**/api/saved')
  await fakeSave(page, 404, { message: '저장한 코스를 찾지 못했습니다.' })
  await save(page).click()
  await expect(said(page)).toHaveText('저장한 코스를 찾지 못했습니다.')
  await expect(save(page)).toHaveText('이 코스 저장')
  await page.unroute('**/api/saved')
  await fakeSave(page, 401, { message: '로그인이 필요합니다.' })
  await save(page).click()
  await expect(said(page)).toHaveText('로그인이 필요합니다.')
  await expect(save(page)).toHaveText('로그인하고 저장')
  await expect(items).toHaveCount(3)
})

test('저장하는 중에는 고칠 수 없고, 앱 안의 브라우저에서는 구글로 가지 않는다', async ({ page, context, browser }) => {
  await context.addCookies((await signIn()).cookies)
  const items = await open(page)
  await page.route('**/api/saved', () => {})
  await save(page).click()
  await expect(said(page)).toHaveText('저장하고 있습니다.')
  await page.getByRole('button', { name: '성수연방 앞으로' }).click({ force: true })
  await expect(items.nth(0)).toContainText('제주국수')

  const inApp = await browser.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36 KAKAOTALK 11.2.0' })
  const inAppItems = await open(inApp, course)
  await save(inApp).click()
  await expect(said(inApp)).toContainText('다른 브라우저로 열어 주세요')
  await expect(inAppItems).toHaveCount(3)
  await inApp.close()
})

test('로그인하고 저장한 뒤 고치고, 내 코스에 다녀와도 다시 저장하지 않는다', async ({ page, context }) => {
  const sent = await fakeSave(page)
  await fakeGoogle(page, 'done', async () => context.addCookies((await signIn()).cookies))
  const items = await open(page)
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  await items.nth(1).locator('summary').click()
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await page.getByRole('link', { name: '내 코스에서 보기' }).click()
  await expect(page).toHaveURL(`/courses/${id}`)
  await expect(page.getByText('저장한 코스를 찾지 못했습니다.')).toBeVisible()
  await page.goBack()
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(save(page)).toHaveText('바뀐 코스 저장')
  await page.waitForTimeout(500)
  expect(sent).toHaveLength(1)
})

test('위쪽 버튼으로 로그인해도 고치던 코스가 남고, 저장은 누를 때 한다', async ({ page, context }) => {
  const sent = await fakeSave(page)
  await fakeGoogle(page, 'done', async () => context.addCookies((await signIn()).cookies))
  const items = await open(page)
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await openLogin(page)
  await page.getByRole('button', { name: '구글로 로그인' }).click()
  await expect(save(page)).toHaveText('이 코스 저장')
  await expect(items.nth(0)).toContainText('성수연방')
  await expect(said(page)).toHaveText('')
  expect(sent).toHaveLength(0)
})

test('로그인하고 돌아와 조건을 바꾸면 골랐던 조건이 남아 있다', async ({ page }) => {
  await fakeMap(page)
  await fakeGoogle(page, 'failed')
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await page.getByRole('radio', { name: '도심' }).check()
  await page.getByRole('radio', { name: '안국' }).check()
  const date = await page.getByLabel('날짜').getAttribute('max')
  await otherDay(page)
  await page.getByLabel('날짜').fill(date!)
  await page.getByLabel('시작하는 시각').selectOption('14:00')
  await page.getByLabel('끝나는 시각').selectOption('21:00')
  await page.getByRole('checkbox', { name: '카페' }).uncheck()
  await page.getByRole('checkbox', { name: '쇼핑' }).check()
  await openMore(page)
  await page.getByLabel('바라는 점').fill('조용한 곳')
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await save(page).click()
  await expect(said(page)).toHaveText('로그인하지 않아 저장하지 않았습니다.')

  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(page.getByRole('radio', { name: '안국' })).toBeChecked()
  await expect(page.getByLabel('날짜')).toHaveValue(date!)
  await expect(page.getByLabel('시작하는 시각')).toHaveValue(String(14 * 60))
  await expect(page.getByLabel('끝나는 시각')).toHaveValue(String(21 * 60))
  await expect(page.getByRole('checkbox', { name: '카페' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: '쇼핑' })).toBeChecked()
  await expect(page.getByLabel('바라는 점')).toHaveValue('조용한 곳')
})

test('로그인 요청이 끊기면 이유를 말하고, 코스를 저장소에 남기지 않는다', async ({ page }) => {
  await page.route('**/api/auth/sign-in/social', (route) => route.abort())
  const items = await open(page)
  await save(page).click()
  await expect(said(page)).toHaveText('지금은 로그인할 수 없습니다. 잠시 뒤 다시 눌러 주세요.')
  await expect(items).toHaveCount(3)
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('브라우저가 화면을 그대로 되살리면 맡겨 둔 코스를 버린다', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    sessionStorage.setItem('harucourse:draft', '{}')
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('로그인이 풀린 뒤 다시 로그인해 저장하면 같은 코스를 바꾼다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  const items = await open(page)
  await fakeSave(page)
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  await page.getByRole('button', { name: '성수연방 앞으로' }).click()
  await page.unroute('**/api/saved')
  await fakeSave(page, 401, { message: '로그인이 필요합니다.' })
  await save(page).click()
  await expect(save(page)).toHaveText('로그인하고 저장')
  await page.unroute('**/api/saved')
  const sent = await fakeSave(page)
  await fakeGoogle(page, 'done', async () => context.addCookies((await signIn()).cookies))
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  await expect(items.nth(0)).toContainText('성수연방')
  expect(sent.map((body) => body.id)).toEqual([id])
})

test('저장한 뒤 위쪽 버튼으로 로그인해도 저장한 코스로 남는다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  await open(page)
  await fakeSave(page)
  await save(page).click()
  await expect(said(page)).toHaveText('저장했습니다.')
  await page.getByRole('navigation', { name: '계정' }).getByRole('button', { name: '로그아웃' }).click()
  await fakeGoogle(page, 'done', async () => context.addCookies((await signIn()).cookies))
  await openLogin(page)
  await page.getByRole('button', { name: '구글로 로그인' }).click()
  await expect(page.getByRole('navigation', { name: '계정' }).getByRole('button', { name: '로그아웃' })).toBeVisible()
  await expect(page.getByRole('link', { name: '내 코스에서 보기' })).toHaveAttribute('href', `/courses/${id}`)
  await expect(save(page)).toHaveCount(0)
})

test('구글로 가는 동안 기다리라고 알리고, 그사이 고친 것도 남는다', async ({ page }) => {
  const items = await open(page)
  let answer = () => {}
  const asked = new Promise<void>((done) => { answer = done })
  await page.route('**/api/auth/sign-in/social', async (route) => { await asked; await route.fulfill({ json: { url: 'http://localhost:3100/slow', redirect: true } }) })
  await page.route('**/slow', async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.fulfill({ status: 302, headers: { location: '/?login=failed&error=access_denied' } })
  })
  await save(page).click()
  await expect(said(page)).toHaveText('구글로 가고 있습니다.')
  // 이동하는 동안에는 Playwright가 화면을 만지지 못하므로, 코스를 맡긴 뒤에 누르도록 화면 안에 걸어 둔다.
  await page.evaluate(() => {
    const timer = setInterval(() => {
      if (!sessionStorage.getItem('harucourse:draft')) return
      clearInterval(timer)
      setTimeout(() => document.querySelector<HTMLButtonElement>('[aria-label="성수연방 앞으로"]')!.click(), 300)
    }, 20)
  })
  answer()
  await expect(said(page)).toHaveText('로그인하지 않아 저장하지 않았습니다.')
  await expect(items.nth(0)).toContainText('성수연방')
})

test('저장한 뒤 키보드 초점이 내 코스에서 보기로 간다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  await fakeSave(page)
  await open(page)
  await save(page).focus()
  await page.keyboard.press('Enter')
  await expect(said(page)).toHaveText('저장했습니다.')
  await expect(page.getByRole('link', { name: '내 코스에서 보기' })).toBeFocused()
})

test('위쪽 버튼으로 로그인하다 취소하면 알려 주고 주소를 되돌린다', async ({ page }) => {
  await fakeGoogle(page, 'failed')
  for (const path of ['/', '/courses']) {
    await page.goto(path)
    const menu = page.getByRole('navigation', { name: '계정' })
    await openLogin(page)
    await page.getByRole('dialog').getByRole('button', { name: '구글로 로그인' }).click()
    await expect(menu.getByRole('status')).toHaveText('로그인하지 못했습니다. 다시 하려면 버튼을 눌러 주세요.')
    await expect(page).toHaveURL(path)
  }
})

test('저장하지 않은 코스도 새로고침하면 그대로 나오고, 조건을 바꾸러 돌아간 뒤에는 나오지 않는다', async ({ page }) => {
  const items = await open(page)
  await page.reload()
  await expect(items).toHaveCount(3)
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: '코스 만들기' })).toBeVisible()
  await expect(items).toHaveCount(0)
})
