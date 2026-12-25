import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { db } from '../src/server/db'
import { signIn } from '../test/setup/auth'
import { course, translate } from './course-fixture'
import { fakeMap } from './fake-map'

const updatedAt = new Date('2027-01-02T16:00:00Z') // 서울 1월 3일
async function owner(page: Page, count = 1) {
  const { user, cookies } = await signIn('실명')
  await page.context().addCookies(cookies)
  const ids: string[] = []
  for (let i = 0; i < count; i += 1) {
    const { id } = await db.savedCourse.create({ data: { userId: user.id, areaId: i ? 'hongdae' : 'seongsu', date: '2027-01-04', start: 720, end: 1140, stops: course.stops, updatedAt: new Date(updatedAt.getTime() - i * 1000) } })
    ids.push(id)
  }
  await fakeMap(page)
  return ids
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= 390)

test('내 코스: 로그인 전, 비어 있을 때, 목록', async ({ page }) => {
  await page.goto('/courses')
  await expect(page.getByRole('main').getByRole('button', { name: '구글로 로그인' })).toBeVisible()
  await owner(page, 0)
  await page.reload()
  await expect(page.getByText('저장한 코스가 없습니다.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: '코스 만들기' })).toHaveAttribute('href', '/')
  const [id] = await owner(page, 2)
  await page.reload()
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('성수')
  await expect(items.nth(0)).toContainText('2027년 1월 4일')
  await expect(items.nth(0)).toContainText('제주국수, 성수연방')
  await expect(items.nth(1)).toContainText('홍대')
  expect(await fits(page)).toBe(true)
  await items.nth(0).getByRole('link').click()
  await expect(page).toHaveURL(`/courses/${id}`)
})

test('내 코스 목록에서 오늘 코스가 맨 위에 오고, 거기에만 오늘이라고 표시한다', async ({ page }) => {
  const [id] = await owner(page, 2)
  await db.savedCourse.update({ where: { id }, data: { date: new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) } })
  await db.savedCourse.updateMany({ where: { id: { not: id }, areaId: 'hongdae' }, data: { date: '2026-01-04' } })
  await page.goto('/courses')
  const items = page.getByRole('main').getByRole('listitem')
  // 홍대를 더 늦게 고쳤어도 오늘 코스가 먼저다.
  await expect(items.nth(0)).toContainText('성수 하루코스')
  await expect(items.nth(0).getByText('오늘', { exact: true })).toBeVisible()
  await expect(items.nth(1)).toContainText('홍대 하루코스')
  await expect(page.getByText('오늘', { exact: true })).toHaveCount(1)
  expect(await fits(page)).toBe(true)
})

test('공유하면 로그인하지 않은 사람도 보고, 끄면 볼 수 없다', async ({ page, browser }) => {
  const [id] = await owner(page)
  await page.goto(`/courses/${id}`)
  await page.getByRole('button', { name: '공유 링크 만들기' }).click()
  const address = page.getByRole('textbox', { name: '공유 주소' })
  await expect(address).toHaveValue(/^http:\/\/localhost:3100\/s\/[0-9a-f-]{36}$/)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: '복사' }).click()
  await expect(page.locator('.said')).toHaveText('복사했습니다.')
  const url = await address.inputValue()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
  expect(await fits(page)).toBe(true)

  // 카카오톡이 링크를 읽을 때처럼 부른다. 화면을 그리지 않고 head만 본다.
  const preview = async () => (await (await page.request.get(url, { headers: { 'user-agent': 'facebookexternalhit/1.1; kakaotalk-scrap/1.0' } })).text()).split('</head>')[0]
  const head = await preview()
  expect(head).toContain('property="og:title" content="성수 하루코스"')
  expect(head).toContain('property="og:description" content="2027년 1월 4일 월요일, 12:00부터 19:00까지 3곳을 갑니다"')
  expect(head).not.toContain('제주국수')
  const image = head.match(/property="og:image" content="([^"]+)"/)![1]
  expect(new URL(image).pathname).toBe('/og/seongsu.png')
  expect((await page.request.get(new URL(image).pathname)).headers()['content-type']).toBe('image/png')

  const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await fakeMap(guest)
  await guest.goto(url)
  const main = guest.getByRole('main')
  await expect(main.getByRole('heading', { name: '성수 하루코스' })).toBeVisible()
  await expect(guest).toHaveTitle('성수 하루코스')
  await expect(main.getByRole('list', { name: '일정' }).getByRole('listitem')).toHaveCount(3)
  await expect(guest.getByRole('region', { name: '지도' }).getByRole('button', { name: '1·2·3번 제주국수, 성수연방' })).toBeVisible()
  await expect(main).toContainText('1월 3일에 저장한 코스입니다. 영업시간은 바뀌었을 수 있으니 가기 전에 한 번 더 확인하세요.')
  for (const name of [/앞으로$/, /바꾸기$/, /고정$/, /저장/, /삭제/, /공유/]) await expect(main.getByRole('button', { name })).toHaveCount(0)
  await main.locator('summary').first().click()
  await expect(main.getByRole('button', { name: '제주국수 정보가 달라요' })).toBeVisible()
  expect(await guest.content()).not.toContain('실명')
  await expect(guest.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/)
  expect(await fits(guest)).toBe(true)

  await page.getByRole('button', { name: '공유 끄기' }).click()
  await expect(page.getByRole('button', { name: '공유 링크 만들기' })).toBeVisible()
  expect(await preview()).not.toMatch(/성수|1월 4일|seongsu/)
  for (const gone of [url, url.replace(/[^/]+$/, 'x')]) {
    await guest.goto(gone)
    await expect(main).toContainText('공유가 끝났거나 없는 코스입니다.')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('공유한 코스')
  }
  await guest.goto(page.url())
  await expect(main).toContainText('저장한 코스를 보려면 로그인하세요.')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('내 코스')
  await guest.context().close()
})

test('휴대폰의 공유 창으로 보내고, 닫거나 안 열려도 주소는 남는다', async ({ page }) => {
  const [id] = await owner(page)
  await page.addInitScript(() => {
    const sent: ShareData[] = []
    const answers = ['', 'AbortError', 'InvalidStateError', 'NotAllowedError']
    Object.assign(window, { sent })
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
      const name = answers[sent.push(data) - 1]
      if (name) throw new DOMException('', name)
    } })
  })
  await page.goto(`/courses/${id}`)
  await page.getByRole('button', { name: '공유 링크 만들기' }).click()
  const url = await page.getByRole('textbox', { name: '공유 주소' }).inputValue()
  const send = page.getByRole('button', { name: '보내기' })
  const sentLinks = () => page.evaluate(() => (window as unknown as { sent: ShareData[] }).sent)
  await send.click()
  expect(await sentLinks()).toEqual([{ title: '성수 하루코스', url }])
  for (const times of [2, 3]) {
    await send.click()
    await expect.poll(async () => (await sentLinks()).length).toBe(times)
    await expect(page.locator('.said')).toBeEmpty()
  }
  await send.click()
  await expect(page.locator('.said')).toHaveText('공유 창을 열지 못했습니다. 주소를 복사해 보내 주세요.')
  await expect(page.getByRole('button', { name: '복사' })).toBeVisible()
  expect(await fits(page)).toBe(true)
})

test('공유 화면이 준비되기 전에 사진이 실패해도 깨진 자리가 남지 않는다', async ({ page }) => {
  const [id] = await owner(page)
  const photo = { url: 'https://tong.visitkorea.or.kr/gone.jpg', license: 'Type3' }
  const shareId = crypto.randomUUID()
  await db.savedCourse.update({ where: { id }, data: { shareId, stops: [{ ...course.stops[0], photo }, course.stops[1]] } })
  await page.route(photo.url, (route) => route.fulfill({ status: 404 }))
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_next/static/**/*.js*', async (route) => { await held; await route.continue() })
  await page.goto(`/s/${shareId}`, { waitUntil: 'commit' })
  const failed = page.waitForResponse(photo.url)
  await page.locator('summary').first().click()
  await failed
  await expect(page.locator('figure')).toHaveCount(1)
  release()
  await expect(page.locator('figure')).toHaveCount(0)
})

test('복사가 막혀도 주소를 고를 수 있고, 지도가 없어도 일정이 보인다', async ({ page }) => {
  const [id] = await owner(page)
  await page.unrouteAll()
  await page.route('**/dapi.kakao.com/**', (route) => route.abort())
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); Object.defineProperty(navigator, 'share', { value: undefined }) })
  await page.goto(`/courses/${id}`)
  await expect(page.getByRole('list', { name: '일정' }).getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '공유 링크 만들기' }).click()
  await expect(page.getByRole('button', { name: '보내기' })).toHaveCount(0)
  await page.getByRole('button', { name: '복사' }).click()
  await expect(page.locator('.said')).toHaveText('복사하지 못했습니다. 선택된 주소를 직접 복사해 주세요.')
  expect(await page.evaluate(() => getSelection()!.toString())).toContain('/s/')
})

test('두 번 눌러 삭제하고, 남의 코스는 없는 코스로 보인다', async ({ page }) => {
  const [id, other] = await owner(page, 2)
  await page.goto(`/courses/${id}`)
  await page.getByRole('button', { name: '삭제', exact: true }).click()
  await page.getByRole('button', { name: '그만두기' }).press('Enter')
  await expect(page.getByRole('button', { name: '삭제', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '코스 삭제' })).toHaveAccessibleDescription('삭제하면 되돌릴 수 없습니다.')
  await page.getByRole('button', { name: '코스 삭제' }).click()
  await expect(page).toHaveURL('/courses')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
  await page.goto(`/courses/${id}`)
  await expect(page.getByRole('main')).toContainText('저장한 코스를 찾지 못했습니다.')
  await owner(page)
  await page.goto(`/courses/${other}`)
  await expect(page.getByRole('main')).toContainText('저장한 코스를 찾지 못했습니다.')
})

test('공유를 켜고 끄면 키보드 초점이 남고, 뒤로 간 목록에 바로 보인다', async ({ page }) => {
  await owner(page)
  await page.goto('/courses')
  const item = page.locator('.saved-list').getByRole('listitem')
  const share = page.getByRole('button', { name: '공유 링크 만들기' })
  await item.getByRole('link').click()
  await share.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: '공유 주소' })).toBeFocused()
  await page.goBack()
  await expect(item).toBeVisible()
  expect(await item.innerText()).toContain('공유 중')
  await item.getByRole('link').click()
  await page.getByRole('button', { name: '공유 끄기' }).focus()
  await page.keyboard.press('Enter')
  await expect(share).toBeFocused()
  await page.goBack()
  await expect(item).toBeVisible()
  expect(await item.innerText()).not.toContain('공유 중')
})

test('코스 날이면 지금 할 일이 시각에 따라 바뀌고, 다른 날에는 없다', async ({ page }) => {
  const [id] = await owner(page)
  await db.savedCourse.update({ where: { id }, data: { date: '2026-01-04' } })
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)
  const at = (time: string) => new Date(`${today}T${time}:00+09:00`)
  const [first, second] = course.stops
  await page.route('**/api/courses/routes', (route) => route.fulfill({ json: { routes: [{ minutes: 9, transfers: 0, path: [] }, null] } }))
  await page.goto(`/courses/${id}`)
  await expect(page.getByRole('list', { name: '일정' })).toBeVisible()
  const now = page.getByRole('region', { name: '지금 할 일' })
  await expect(now).toHaveCount(0)
  const shareId = randomUUID()
  await db.savedCourse.update({ where: { id }, data: { shareId, date: today, stops: [first, { ...second, start: 800, end: 860 }] } })
  await page.clock.install({ time: at('11:00') })
  await page.goto(`/courses/${id}`)
  await expect(now).toBeVisible()
  // 오늘 안내가 지도를 아래로 밀어내지 않는다.
  expect((await page.getByRole('region', { name: '지도' }).boundingBox())!.y).toBeLessThan(300)
  await page.clock.runFor(30_000)
  await expect(now).toContainText('12:00에 시작합니다.')
  for (const [time, text] of [['12:10', '13:11에 출발, 성수연방까지 걸어서 9분'], ['13:15', '13:20까지 도착'], ['13:30', '14:20에 코스가 끝납니다.'], ['14:20', '오늘 코스가 끝났습니다.']]) {
    await page.clock.setSystemTime(at(time))
    await page.clock.runFor(21_000)
    await expect(now).toContainText(text)
    await expect(now.getByRole('link', { name: '성수연방 길찾기' })).toHaveCount(text.includes('출발') || text.includes('도착') ? 1 : 0)
  }
  // 다른 화면에 다녀와도 옛 안내가 남지 않는다.
  await page.getByRole('link', { name: '내 코스 목록' }).click()
  await expect(page).toHaveURL('/courses')
  await page.clock.setSystemTime(at('12:10'))
  await page.getByRole('main').getByRole('listitem').getByRole('link').click()
  await expect(now).toContainText('13:11에 출발', { timeout: 3000 })
  expect(await fits(page)).toBe(true)
  await page.goto(`/s/${shareId}`)
  await page.clock.runFor(21_000)
  await expect(now).toContainText('13:11에 출발')
})

test('방금 만든 오늘 코스에도 지금 할 일이 있다', async ({ page }) => {
  await page.clock.install({ time: new Date(`${new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)}T09:00:00+09:00`) })
  await page.goto('/')
  await page.getByRole('radio', { name: '오늘' }).check()
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await expect(page.getByRole('region', { name: '지금 할 일' })).toContainText('12:00에 시작합니다.')
})

test('홈 화면에 추가할 이름과 아이콘이 있다', async ({ page, request }) => {
  await page.goto('/')
  const manifest = await (await request.get((await page.locator('link[rel=manifest]').getAttribute('href'))!)).json()
  expect(manifest).toMatchObject({ name: '하루코스', display: 'standalone', start_url: '/' })
  for (const { src } of manifest.icons) expect((await request.get(src)).headers()['content-type']).toBe('image/png')
  expect((await request.get((await page.locator('link[rel=apple-touch-icon]').getAttribute('href'))!)).ok()).toBe(true)
})

test('브라우저 번역을 켠 채로 공유를 켜고 꺼도 목록에 바로 보인다', async ({ page }) => {
  const [id] = await owner(page)
  await page.goto('/courses')
  const link = page.getByRole('link', { name: /성수 하루코스/ })
  await expect(link).toBeVisible()
  await page.waitForLoadState('networkidle')
  await translate(page)
  for (const [button, shown] of [['공유 링크 만들기', 1], ['공유 끄기', 0]] as const) {
    await link.click()
    await expect(page).toHaveURL(`/courses/${id}`)
    await page.getByRole('button', { name: button }).click()
    await expect(page.getByRole('button', { name: shown ? '공유 끄기' : '공유 링크 만들기' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL('/courses')
    await expect(link).toBeVisible()
    await expect(link.getByText('공유 중')).toHaveCount(shown)
  }
})

test('공유를 켜고 꺼도 지도를 다시 그리지 않고 고른 장소가 남는다', async ({ page }) => {
  const [id] = await owner(page)
  await page.goto(`/courses/${id}`)
  const pin = page.getByRole('region', { name: '지도' }).getByRole('button', { name: '1·2·3번 제주국수, 성수연방' })
  await pin.click()
  await pin.evaluate((el) => { el.dataset.kept = 'yes' })
  for (const name of ['공유 링크 만들기', '공유 끄기']) {
    const refreshed = page.waitForResponse((response) => response.url().includes(`/courses/${id}?_rsc`))
    await page.getByRole('button', { name }).click()
    await (await refreshed).finished()
    await page.waitForTimeout(300)
    await expect(pin).toHaveAttribute('data-kept', 'yes')
    await expect(pin).toHaveAttribute('aria-pressed', 'true')
  }
})
