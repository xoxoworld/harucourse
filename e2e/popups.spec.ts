import { expect, test, type Page } from '@playwright/test'
import { db } from '../src/server/db'
import { signIn } from '../test/setup/auth'
import { course, stop } from './course-fixture'
import { fakeMap } from './fake-map'

const main = (page: Page) => page.getByRole('main')
const items = (page: Page) => main(page).getByRole('listitem')
const map = (page: Page) => page.getByRole('region', { name: '지도' })
const where = (page: Page) => page.locator('.where')
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= 390)
const value = { title: '향수 팝업', lat: 37.5446, lng: 127.0557, firstDay: '2026-12-01', lastDay: '2099-12-28', opens: 660, closes: 1200, url: 'https://brand.example/popup' }

async function owner(page: Page, ...popups: Partial<typeof value>[]) {
  const { user, cookies } = await signIn()
  await page.context().addCookies(cookies)
  await fakeMap(page)
  const ids: string[] = []
  for (const extra of popups) ids.push((await db.popup.create({ data: { ...value, ...extra, userId: user.id } })).id)
  return { user, ids }
}
/** 가짜 지도에서 이 자리를 누른다. */
async function clickMap(page: Page, lat: number, lng: number) {
  await page.evaluate((point) => { Object.assign(window, { fakePoint: point }) }, { lat, lng })
  await map(page).click({ position: { x: 5, y: 5 } })
}

test('로그인해야 팝업을 고르고 등록할 수 있다', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('checkbox', { name: '맛집' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '계정' }).getByRole('button')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: '팝업' })).toHaveCount(0)
  for (const path of ['/popups', '/popups/new']) {
    await page.goto(path)
    await expect(main(page)).toContainText('팝업을 등록하려면 로그인하세요.')
    await expect(main(page).getByRole('button', { name: '구글로 로그인' })).toBeVisible()
  }

  await owner(page)
  await page.goto('/')
  await page.getByRole('checkbox', { name: '팝업' }).check()
  let sent: { tastes: string[] } | null = null
  await page.route('**/api/courses', async (route) => { sent = route.request().postDataJSON(); await route.fulfill({ json: course }) })
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(page.getByRole('list', { name: '일정' })).toBeVisible()
  expect(sent!.tastes).toEqual(['food', 'cafe', 'popup'])
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '내 팝업' }).click()
  await expect(main(page)).toContainText('등록한 팝업이 없습니다.')
})

test('지도에서 위치를 골라 등록하고, 이어서 하나 더 등록한다', async ({ page }) => {
  await owner(page)
  await page.goto('/popups')
  await page.getByRole('link', { name: '팝업 등록' }).click()
  await page.getByLabel('이름').fill('향수 팝업')
  await page.getByLabel('시작하는 날').fill('2026-12-01')
  await page.getByLabel('끝나는 날').fill('2099-12-28')
  await page.getByLabel('여는 시각').selectOption('11:00')
  await page.getByLabel('닫는 시각').selectOption('20:00')
  await page.getByRole('textbox', { name: '링크' }).fill('https://brand.example/popup')
  await expect(where(page)).toHaveText('아직 고르지 않았습니다.')
  await clickMap(page, 37.5446 + 200 / 111_195, 127.0557)
  await expect(where(page)).toHaveText('성수역에서 북쪽으로 약 200m')
  await expect(map(page).locator('.pin-here')).toHaveCount(1)
  expect(await fits(page)).toBe(true)
  await expect(page.getByRole('button', { name: '등록', exact: true })).toHaveCSS('background-color', 'rgb(23, 35, 63)')
  const tops = await page.locator('.moves button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(1)
  await expect(page.getByRole('button', { name: '등록', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '등록', exact: true }).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })

  await expect(page).toHaveURL('/popups')
  await expect(items(page)).toHaveCount(1)
  for (const text of ['향수 팝업', '2099년 12월 28일', '11:00부터 20:00까지', '성수역에서 북쪽으로 약 200m']) await expect(items(page)).toContainText(text)
  const link = items(page).getByRole('link', { name: '향수 팝업 링크 열기' })
  await expect(link).toHaveAttribute('href', 'https://brand.example/popup')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(await fits(page)).toBe(true)

  await page.getByRole('link', { name: '팝업 등록' }).click()
  await expect(page.getByLabel('이름')).toHaveValue('')
  await expect(where(page)).toHaveText('아직 고르지 않았습니다.')
  await page.getByLabel('이름').fill('둘째')
  await page.getByLabel('끝나는 날').fill('2099-12-29')
  await clickMap(page, 37.5446, 127.0557)
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(items(page)).toHaveCount(2)
})

test('위치를 고르지 않으면 보내지 않고, 서버가 거절하면 쓴 것을 남긴다', async ({ page }) => {
  await owner(page)
  await page.goto('/popups/new')
  let sent = 0
  page.on('request', (request) => { if (request.url().endsWith('/api/popups')) sent += 1 })
  await page.getByLabel('이름').fill('지난 팝업')
  await page.getByLabel('시작하는 날').fill('2020-01-01')
  await page.getByLabel('끝나는 날').fill('2020-01-02')
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(main(page).getByRole('alert')).toHaveText('지도에서 위치를 골라 주세요.')
  await expect(where(page)).toBeFocused()
  expect(sent).toBe(0)
  await clickMap(page, 37.5446, 127.0557)
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(main(page).getByRole('alert')).toHaveText('이미 끝난 팝업입니다.')
  await expect(page.getByLabel('이름')).toHaveValue('지난 팝업')
  await expect(where(page)).toHaveText('성수역')
  await page.route('**/api/popups', (route) => route.abort())
  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect(main(page).getByRole('alert')).toHaveText('연결을 확인하고 다시 눌러 주세요.')
})

test('화면이 준비되기 전에 등록을 눌러도 쓴 것이 남는다', async ({ page }) => {
  await owner(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_next/static/**/*.js*', async (route) => { await held; await route.continue() })
  await page.goto('/popups/new', { waitUntil: 'commit' })
  await page.getByLabel('이름').fill('향수 팝업')
  await page.getByLabel('끝나는 날').fill('2099-12-28')
  await page.getByRole('button', { name: '등록' }).click({ force: true })
  release()
  await page.getByRole('button', { name: '등록' }).click()
  await expect(main(page).getByRole('alert')).not.toBeEmpty()
  await expect(page.getByLabel('이름')).toHaveValue('향수 팝업')
  expect(new URL(page.url()).search).toBe('')
})

test('위치를 고르는 지도가 안 뜨면 다시 불러와 누를 수 있다', async ({ page }) => {
  await owner(page)
  await page.unrouteAll()
  await page.route('**/dapi.kakao.com/**', (route) => route.abort())
  await page.goto('/popups/new')
  const again = page.getByRole('button', { name: '지도 다시 불러오기' })
  await expect(again).toBeVisible()
  await page.unrouteAll()
  await fakeMap(page)
  await again.press('Enter')
  await expect(map(page)).toBeFocused()
  await clickMap(page, 37.5446 + 200 / 111_195, 127.0557)
  await expect(where(page)).toHaveText('성수역에서 북쪽으로 약 200m')
})

test('지도가 없어도 키보드만으로 위치를 정한다', async ({ page }) => {
  await owner(page)
  await page.unrouteAll()
  await page.route('**/dapi.kakao.com/**', (route) => route.abort())
  await page.goto('/popups/new')
  await expect(main(page)).toContainText('지도를 불러오지 못했습니다. “북쪽으로” 같은 방향 버튼으로 위치를 옮겨 주세요.')
  await page.getByLabel('이름').fill('키보드 팝업')
  await page.getByLabel('끝나는 날').fill('2099-12-28')
  await expect(main(page)).toContainText('역에서 1km 안이면 성수 코스에')
  await page.getByRole('radio', { name: '상봉' }).press('Space')
  await expect(main(page)).toContainText('역에서 3km 안이면 상봉 코스에')
  await page.getByRole('radio', { name: '도심' }).press('Space')
  await expect(page.getByRole('radio', { name: '종로' })).toBeChecked()
  for (const [name, text] of [['북쪽으로', '종로3가역에서 북쪽으로 약 50m'], ['북쪽으로', '종로3가역에서 북쪽으로 약 100m'], ['동쪽으로', '종로3가역에서 북동쪽으로 약 110m']]) {
    await page.getByRole('button', { name }).press('Enter')
    await expect(where(page)).toHaveText(text)
  }
  await expect(page.getByRole('button', { name: '등록', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '등록', exact: true }).press('Enter')
  await expect(items(page)).toContainText('종로3가역에서 북동쪽으로 약 110m')
  await expect(items(page)).toContainText('영업시간 미확인')
})

test('Tab으로 옮겨 다녀도 초점이 아래 메뉴에 가리지 않는다', async ({ page }) => {
  await owner(page)
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/popups/new')
  await page.waitForLoadState('networkidle')
  await page.getByLabel('이름').focus()
  const submit = page.getByRole('button', { name: '등록', exact: true })
  for (let i = 0; i < 40 && !(await submit.evaluate((el) => el === document.activeElement)); i += 1) {
    await page.keyboard.press('Tab')
    await expect.poll(() => page.evaluate(() => document.activeElement!.getBoundingClientRect().bottom - document.querySelector('.menu')!.getBoundingClientRect().top)).toBeLessThanOrEqual(0)
  }
  await expect(submit).toBeFocused()
})

test('고치고, 두 번 눌러 삭제한다. 끝난 것도 목록에 남고 남의 것은 없는 것으로 보인다', async ({ page }) => {
  const { ids: [theirs] } = await owner(page, {})
  const { ids: [id] } = await owner(page, {}, { title: '옛 팝업', firstDay: '2020-01-01', lastDay: '2020-01-02' })
  await page.goto(`/popups/${theirs}`)
  await expect(main(page)).toContainText('등록한 팝업을 찾지 못했습니다.')
  await page.goto('/popups')
  await expect(items(page)).toHaveCount(2)
  await expect(items(page).nth(0)).not.toContainText('끝남')
  await expect(items(page).nth(1)).toContainText('끝남')
  await items(page).nth(0).getByRole('link', { name: '향수 팝업', exact: true }).click()
  await expect(page).toHaveURL(`/popups/${id}`)
  await expect(page.getByLabel('이름')).toHaveValue('향수 팝업')
  await expect(page.getByLabel('여는 시각')).toHaveValue('660')
  await expect(page.getByRole('textbox', { name: '링크' })).toHaveValue('https://brand.example/popup')
  await expect(where(page)).toHaveText('성수역')
  await page.getByLabel('이름').fill('새 이름')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(items(page).nth(0)).toContainText('새 이름')
  await items(page).nth(0).getByRole('link', { name: '새 이름', exact: true }).click()
  await page.getByRole('button', { name: '삭제', exact: true }).click()
  await expect(page.getByRole('button', { name: '그만두기' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '삭제', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '팝업 삭제' })).toHaveAccessibleDescription('삭제하면 되돌릴 수 없습니다.')
  await page.getByRole('button', { name: '팝업 삭제' }).click()
  await expect(page).toHaveURL('/popups')
  await expect(items(page)).toHaveCount(1)
  await expect(items(page)).toContainText('옛 팝업')
})

test('공유한 코스에는 이름과 끝나는 날만 보이고 링크는 없다', async ({ page, browser }) => {
  const { user, ids: [id] } = await owner(page, {})
  const shareId = crypto.randomUUID()
  const stops = [stop(id, '향수 팝업', 720, { taste: 'popup', until: '2099-12-28', travel: null, restKnown: false, restText: null })]
  await db.savedCourse.create({ data: { userId: user.id, areaId: 'seongsu', date: '2027-01-04', start: 720, end: 1140, stops, shareId } })
  const guest = await (await browser.newContext()).newPage()
  await fakeMap(guest)
  await guest.goto(`/s/${shareId}`)
  const item = main(guest).getByRole('list', { name: '일정' }).getByRole('listitem')
  for (const text of ['향수 팝업', '팝업', '12/28까지', '쉬는 날을 확인하세요']) await expect(item).toContainText(text)
  expect(await guest.content()).not.toContain('brand.example')
  await guest.context().close()
})

test('개인정보 안내에 팝업이 있다', async ({ page }) => {
  await page.goto('/privacy')
  for (const text of ['등록한 팝업의 이름', '팝업의 이름, 위치, 영업시간과', '등록한 팝업도 바로 지워집니다']) await expect(main(page)).toContainText(text)
})
