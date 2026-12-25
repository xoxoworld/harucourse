import { expect, test, type Page } from '@playwright/test'
import { course, openMore, translate } from './course-fixture'
import { fakeMap } from './fake-map'

const place = (id: string, title: string, taste = 'cafe') => ({ id, title, taste, address: `서울 성동구 ${id}길` })
const PLACES = [place('2', '성수연방', 'shopping'), place('1', '제주국수', 'food'), place('9', '카페 어니언'), place('8', '어니언 성수'), ...Array.from({ length: 10 }, (_, i) => place(`5${i}`, `올리브영 ${i}호점`, 'shopping'))]

const search = (page: Page) => page.getByRole('searchbox', { name: '장소 이름' })
const found = (page: Page) => page.getByRole('list', { name: '찾은 곳' }).getByRole('listitem')
const chosen = (page: Page) => page.getByRole('list', { name: /^넣은 곳/ }).getByRole('listitem')
const box = (page: Page) => page.getByRole('group', { name: '꼭 갈 곳' })
async function add(page: Page, text: string, title: string) {
  await search(page).fill(text)
  await page.getByRole('button', { name: `${title} 넣기` }).click()
}
async function setUp(page: Page) {
  const sent: Record<string, unknown>[] = []
  let lists = 0
  await fakeMap(page)
  await page.route('**/api/places/*', (route) => { lists += 1; return route.fulfill({ json: PLACES }) })
  await page.route('**/api/courses', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: course }) })
  return { sent, lists: () => lists }
}

test('이름으로 찾아 넣으면 그 번호를 보내고, 나온 코스에서 고정되어 있다', async ({ page }) => {
  const { sent, lists } = await setUp(page)
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(lists()).toBe(0)
  await openMore(page)
  await search(page).fill('어')
  await expect(found(page)).toHaveCount(0)
  await search(page).fill('어니언')
  await expect(found(page)).toHaveCount(2)
  await expect(found(page).first()).toContainText('어니언 성수')
  await expect(found(page).first()).toContainText('카페, 서울 성동구 8길')
  await search(page).fill('올리브영')
  await expect(found(page)).toHaveCount(8)
  await expect(box(page).getByRole('status')).toContainText('더 있습니다')
  await search(page).fill('블루보틀')
  await expect(box(page).getByRole('status')).toContainText('이 동네 자료에 없습니다.')
  await add(page, '성수연방', '성수연방')
  await expect(search(page)).toBeFocused()
  await expect(search(page)).toHaveValue('')
  await expect(box(page).getByRole('status')).toHaveText('넣음: 성수연방')
  await expect(box(page).getByRole('heading', { name: '넣은 곳 1/3' })).toBeVisible()
  await expect(page.getByRole('button', { name: '성수연방 빼기' })).toHaveAccessibleDescription('쇼핑, 서울 성동구 2길')
  await search(page).fill('성수연방')
  await expect(box(page).getByRole('status')).toHaveText('이미 넣었습니다.')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: '코스 만들기' }).click()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(3)
  expect(sent[0].must).toEqual(['2'])
  expect(lists()).toBe(1)
  await expect(items.nth(1)).toContainText('고정함')
  await expect(items.nth(0)).not.toContainText('고정함')
  await expect(page.getByRole('button', { name: '고정한 곳만 두고 다시 짜기' })).toBeVisible()
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(chosen(page)).toHaveText(/성수연방/)
})

test('브라우저 번역을 켜도 멈추지 않고, 고른 동네와 넣은 곳을 보여 준다', async ({ page }) => {
  await setUp(page)
  await page.route('**/api/courses', (route) => route.fulfill({ status: 503, json: { message: '지금은 만들 수 없습니다.' } }))
  await page.route('**/api/courses/sample/**', (route) => route.fulfill({ status: 503 }))
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await openMore(page)
  await translate(page)
  await page.getByRole('radio', { name: '서북' }).check()
  await page.getByRole('radio', { name: '합정' }).check()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루코스 합정')
  const make = page.getByRole('button', { name: '합정 코스 만들기' })
  await add(page, '어니언', '카페 어니언')
  await expect(page.locator('summary')).toContainText('꼭 갈 곳 1곳, 바라는 점')
  await page.getByRole('button', { name: '카페 어니언 빼기' }).click()
  await expect(page.locator('summary')).toContainText('꼭 갈 곳, 바라는 점')
  await page.getByRole('button', { name: '예시 보기' }).click()
  await expect(page.locator('.submit [role=alert]')).not.toBeEmpty()
  await make.click()
  await expect(page.locator('.submit [role=alert]')).toHaveText('지금은 만들 수 없습니다.')
  await page.route('**/api/courses', () => {})
  await make.click()
  await page.getByRole('button', { name: '그만두기' }).click()
  await expect(page.locator('.submit [role=status]')).toContainText('그만두었습니다.')
  await expect(make).toBeVisible()
})

test('넣지 않으면 보내는 것이 지금과 같다', async ({ page }) => {
  const { sent } = await setUp(page)
  await page.goto('/')
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(page.getByRole('list', { name: '일정' })).toBeVisible()
  expect(sent[0]).not.toHaveProperty('must')
})

test('키보드로 세 곳까지 넣고 빼며, 동네를 바꾸면 비우고 알린다', async ({ page }) => {
  const { sent } = await setUp(page)
  await page.goto('/')
  await openMore(page)
  await search(page).focus()
  for (const title of ['성수연방', '제주국수', '어니언 성수']) {
    await page.keyboard.type(title)
    await expect(found(page).first()).toContainText(title)
    await page.keyboard.press('Enter') // 만들기가 눌리지 않는다
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: `${title} 넣기` })).toBeFocused()
    await page.keyboard.press('Enter')
  }
  expect(sent).toEqual([])
  await expect(search(page)).toHaveCount(0)
  await expect(box(page).getByText('3곳까지 넣을 수 있습니다. 바꾸려면')).toBeFocused()
  await page.getByRole('button', { name: '제주국수 빼기' }).press('Enter')
  await expect(chosen(page)).toHaveCount(2)
  await expect(search(page)).toBeFocused()
  await page.getByRole('radio', { name: '건대' }).check()
  await expect(chosen(page)).toHaveCount(0)
  await expect(page.getByText('동네가 바뀌어 꼭 갈 곳을 비웠습니다.')).toBeVisible()
})

test('목록을 못 받으면 다시 받을 수 있고, 거절한 이유를 보여 준다', async ({ page }) => {
  await setUp(page)
  await page.route('**/api/places/*', (route) => route.fulfill({ status: 503, json: { message: '' } }), { times: 1 })
  await page.goto('/')
  await openMore(page)
  await search(page).focus()
  await expect(box(page).getByRole('status')).toHaveText('장소 목록을 받지 못했습니다. 연결을 확인하고 다시 받아 주세요.')
  await page.keyboard.type('제주') // 글자마다 다시 받지 않는다
  await expect(box(page).getByRole('status')).toHaveText('장소 목록을 받지 못했습니다. 연결을 확인하고 다시 받아 주세요.')
  await page.getByRole('button', { name: '다시 받기' }).click()
  await add(page, '제주', '제주국수')
  const message = '제주국수에 갈 수 없습니다. 그 시각에 영업하지 않습니다.'
  await page.route('**/api/courses', (route) => route.fulfill({ status: 409, json: { message } }))
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(page.locator('form').getByRole('alert')).toHaveText(message)
  await expect(chosen(page)).toHaveCount(1)
})

test('화면이 준비되기 전에 쓴 글자로 찾고, 로그인하고 돌아와도 남는다', async ({ page }) => {
  await setUp(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_next/static/**/*.js*', async (route) => { await held; await route.continue() })
  await page.goto('/', { waitUntil: 'commit' })
  await openMore(page)
  await search(page).fill('어니언')
  release()
  await expect(found(page)).toHaveCount(2)
  const request = { areaId: 'seongsu', date: '2099-01-04', start: 720, end: 1140, tastes: ['food'], note: '', must: ['2'] }
  await page.evaluate((draft) => sessionStorage.setItem('harucourse:draft', JSON.stringify({ version: 2, keptAt: Date.now(), draft })), { request, start: 720, course, saved: null })
  await page.reload()
  await expect(page.getByRole('list', { name: '일정' }).getByRole('listitem').nth(1)).toContainText('고정함')
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(chosen(page)).toHaveText(/성수연방/)
})
