import { expect, test, type Page } from '@playwright/test'
import { clock } from '../src/lib/course-text'
import type { CourseResult } from '../src/server/make-course'
import { open, openMore, otherDay, said, translate } from './course-fixture'
import { FAKE_SDK, fakeMap } from './fake-map'

const stop = { address: '서울 성동구', lat: 37.5446, lng: 127.0557, hoursText: '10:00~22:00', restText: '매주 월요일-수요일', travel: { mode: 'walk', minutes: 8 } } as const
const course: CourseResult = {
  source: 'sample',
  notice: '지금은 AI로 만들 수 없어 예시 코스를 보여 드립니다.',
  stops: [
    { ...stop, placeId: '1', title: '제주국수', taste: 'food', start: 720, end: 780, hours: 'open', restKnown: true, travel: null, reason: '점심으로 좋습니다' },
    { ...stop, placeId: '2', title: '성수연방', taste: 'culture', start: 788, end: 848, hours: 'open', restKnown: false, lat: 37.542, reason: '' },
    { ...stop, placeId: '3', title: '이름이아주아주아주길어서한줄에들어가지않는카페본점성수낙낙플래그십스토어', taste: 'cafe', start: 856, end: 916, hours: 'unknown', restKnown: false, lng: 127.059, reason: '' },
  ],
  dropped: [{ title: '뚝섬미술관', reason: 'closed' }],
}


const blockMap = (page: Page) => page.route('**://dapi.kakao.com/**', (route) => route.abort())
const makeButton = (page: Page) => page.getByRole('button', { name: '코스 만들기' })

test('조건을 고르면 일정과 안내가 시각순으로 보인다', async ({ page }) => {
  await fakeMap(page)
  let sent: Record<string, unknown> = {}
  await page.route('**/api/courses', (route) => { sent = route.request().postDataJSON(); return route.fulfill({ json: course }) })
  await page.goto('/')
  await page.getByRole('radio', { name: '도심' }).check()
  await page.getByRole('radio', { name: '안국' }).check()
  await page.getByRole('checkbox', { name: '쇼핑' }).check()
  await openMore(page)
  await page.getByLabel('바라는 점').fill('조용한 곳')
  await makeButton(page).click()

  await expect(page.getByRole('heading', { name: '안국 하루코스' })).toBeFocused()
  expect(sent).toMatchObject({ areaId: 'anguk', start: 720, end: 1140, tastes: ['shopping', 'food', 'cafe'], note: '조용한 곳' })
  await expect(page.getByText(course.notice!)).toBeVisible()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0)).toContainText('12:00')
  await expect(items.nth(0)).toContainText('1시간')
  await expect(page.getByText('3곳 중 1곳은 가는 시각에 문을 여는 것을 확인했습니다.')).toBeVisible()
  await expect(items.nth(1)).toContainText('약 8분')
  await expect(items.nth(1)).toContainText('쉬는 날을 확인하세요')
  await expect(items.nth(2)).toContainText('영업시간을 확인하세요')
  await items.nth(2).locator('summary').click()
  await expect(items.nth(2).getByText('휴무일: 매주 월요일-수요일')).toBeVisible()
  await expect(page.getByText('영업시간이 맞지 않아 뺀 곳: 뚝섬미술관')).toBeVisible()
  await expect(page.getByText('장소 정보: 한국관광공사 TourAPI')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(page.getByRole('heading', { name: '하루코스' })).toBeFocused()
  await expect(page.getByRole('radio', { name: '안국' })).toBeChecked()
  await expect(page.getByLabel('바라는 점')).toHaveValue('조용한 곳')
})

test('장소는 접혀 있고, 주의와 고정은 접혀 있어도 보인다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  const item = page.getByRole('list', { name: '일정' }).getByRole('listitem').nth(1)
  const pin = item.getByRole('button', { name: '성수연방 고정' })
  await expect(item.getByText('쉬는 날을 확인하세요')).toBeVisible()
  await expect(pin).toBeHidden()
  await item.locator('summary').press('Enter')
  await pin.click()
  await item.locator('summary').press('Enter')
  await expect(pin).toBeHidden()
  await expect(item.getByText('고정함')).toBeVisible()
})

test('접힌 목록은 작은 사진만 받고, 펼치면 큰 사진과 출처가 보이며, 없거나 안 열리면 그렇다고 알린다', async ({ page }) => {
  await fakeMap(page)
  const photo = (name: string) => ({ url: `https://tong.visitkorea.or.kr/${name}_image2_1.jpg`, license: 'Type3' })
  const stops = [{ ...course.stops[0], photo: photo('tall') }, { ...course.stops[1], photo: photo('gone') }, course.stops[2]]
  const asked: string[] = []
  await page.route('https://tong.visitkorea.or.kr/**', (route) => {
    asked.push(route.request().url())
    if (route.request().url().includes('gone')) return route.fulfill({ status: 404 })
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"/>' })
  })
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops } }))
  await page.goto('/')
  await makeButton(page).click()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(3)
  // 작은 사진이 없으면 원본을 한 번 더 찾는다.
  await expect.poll(() => asked.map((url) => url.split('/').at(-1)).sort()).toEqual(['gone_image2_1.jpg', 'gone_image3_1.jpg', 'tall_image3_1.jpg'])
  await expect(items.nth(0).locator('.small')).toHaveCSS('object-fit', 'contain')
  for (const i of [1, 2]) await expect(items.nth(i).getByText('사진 없음')).toBeVisible()
  await expect(page.getByText('사진: 한국관광공사', { exact: true })).toBeVisible()
  for (const i of [0, 1, 2]) await items.nth(i).locator('summary').click()
  const image = items.nth(0).getByRole('img', { name: '제주국수 사진' })
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBe(900)
  await expect(items.nth(0)).toContainText('사진: 한국관광공사, 공공누리 3유형')
  // 세로로 긴 사진도 자르지 않는다.
  await expect(image).toHaveCSS('object-fit', 'contain')
  const box = (await image.boundingBox())!
  expect(box.height).toBeLessThanOrEqual(256)
  const text = (await items.nth(0).locator('.address').boundingBox())!
  expect([box.x, box.width]).toEqual([text.x, text.width])
  await expect(items.nth(1).locator('figure')).toHaveCount(0)
  await expect(items.nth(2).locator('figure')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('넓은 화면에서는 지도가 일정 옆에 붙어 있고, 지도가 없어도 일정이 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops: Array.from({ length: 8 }, (_, i) => ({ ...course.stops[0], placeId: String(i), title: `가게${i}` })) } }))
  await page.goto('/')
  await makeButton(page).click()
  const box = async (name: '지도' | '일정') => (await page.getByRole(name === '지도' ? 'region' : 'list', { name }).boundingBox())!
  expect((await box('지도')).x).toBeGreaterThanOrEqual((await box('일정')).x + (await box('일정')).width)
  await page.mouse.wheel(0, 300)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
  expect((await box('지도')).y).toBe(0)
  await page.locator('.stop summary').first().click()
  await page.getByRole('button', { name: '가게0 뒤로' }).click()
  await expect(said(page)).toBeInViewport()
  await expect(said(page)).not.toBeEmpty()
  await blockMap(page)
  await page.reload()
  await expect(page.getByText('지도를 불러오지 못했습니다')).toBeVisible()
  expect((await page.getByText('지도를 불러오지 못했습니다').boundingBox())!.x).toBeGreaterThanOrEqual((await box('일정')).x + (await box('일정')).width)
  await expect(page.getByRole('heading', { name: '가게0' })).toBeVisible()
})

test('내용을 기다리는 동안 바닥글은 화면 밖에 있어 밀리지 않는다', async ({ browser }) => {
  // 자바스크립트를 끄면 기다리는 화면에 머문다.
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
  await page.goto('/')
  await expect(page.getByText('불러오는 중입니다.')).toBeVisible()
  await expect(page.getByRole('contentinfo')).not.toBeInViewport()
  await page.close()
})

test('노선은 네 역마다 꺾여 이어진다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: '도심' }).check()
  const at = await page.locator('.station').evaluateAll((all) => all.map((el) => { const { x, y } = el.getBoundingClientRect(); return [Math.round(x), Math.round(y)] }))
  expect(at).toHaveLength(7)
  expect([at[4][0], at[5][0], at[6][0]]).toEqual([at[3][0], at[2][0], at[1][0]])
  expect(at[4][1]).toBe(at[6][1])
  expect(at[0][1]).toBe(at[3][1])
  // 꺾인 선의 아래 끝이 다음 줄의 선과 맞는다.
  const ends = await page.locator('.station').evaluateAll(([, , , fourth, fifth]) => {
    const line = (el: Element, pseudo: string) => { const { top, height } = getComputedStyle(el, pseudo); return el.getBoundingClientRect().top + parseFloat(top) + parseFloat(height) }
    return [line(fourth, '::after'), line(fifth, '::before')].map(Math.round)
  })
  expect(ends[0]).toBe(ends[1])
  expect(at[4][1]).toBeGreaterThan(at[3][1])
})

test('지도와 일정의 번호가 서로 강조된다', async ({ page }) => {
  // 움직이는 스크롤에 마우스가 끼어들면 고른 곳이 바뀔 수 있다.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  const map = page.getByRole('region', { name: '지도' })
  const list = page.getByRole('list', { name: '일정' })
  await map.getByRole('button', { name: '2번 성수연방' }).click()
  await expect(list.getByRole('button', { name: '2번 성수연방' })).toHaveAttribute('aria-pressed', 'true')
  // 마우스를 올려도 고른 장소의 노선색 밑줄이 남는다.
  const picked = list.locator('[data-selected=true] h2')
  const line = await picked.evaluate((el) => getComputedStyle(el).textDecoration)
  await picked.hover()
  expect(await picked.evaluate((el) => getComputedStyle(el).textDecoration)).toBe(line)
  await list.getByRole('button', { name: '1번 제주국수' }).click()
  await expect(map.getByRole('button', { name: '1번 제주국수' })).toHaveAttribute('aria-pressed', 'true')
  await expect(map.getByRole('button', { name: '2번 성수연방' })).toHaveAttribute('aria-pressed', 'false')
})

test('일정을 내리면 지나는 장소가 차례로 골라지고, 핀으로 고르면 다른 곳을 거치지 않는다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  const list = page.getByRole('list', { name: '일정' })
  const chosen = () => list.locator('.node').evaluateAll((all) => all.findIndex((el) => el.getAttribute('aria-pressed') === 'true') + 1)
  await expect(list).toBeVisible()
  const seen = [await chosen()]
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  for (let y = 0; y <= end; y += 20) {
    await page.evaluate((to) => new Promise((done) => { scrollTo(0, to); requestAnimationFrame(() => requestAnimationFrame(done)) }), y)
    const now = await chosen()
    if (now !== seen.at(-1)) seen.push(now)
  }
  expect(seen).toEqual([0, 1, 2, 3])
  // 스크롤로 고른 곳은 화면 낭독기에 알리지 않는다.
  await expect(page.getByRole('region', { name: '지도' }).getByRole('status')).toHaveText('')
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(chosen).toBe(0)
  await list.evaluate((el) => {
    const passed: number[] = []
    Object.assign(window, { passed })
    new MutationObserver(() => passed.push([...el.querySelectorAll('.node')].findIndex((node) => node.getAttribute('aria-pressed') === 'true') + 1)).observe(el, { subtree: true, attributeFilter: ['aria-pressed'] })
  })
  await page.getByRole('region', { name: '지도' }).getByRole('button', { name: '3번' }).click()
  await expect(list.getByRole('listitem').nth(2)).toBeInViewport({ ratio: 0.9 })
  expect(await page.evaluate(() => [...new Set((window as unknown as { passed: number[] }).passed)])).toEqual([3])
})

test('핀이나 번호로 고른 뒤 조금 스크롤해도 앞 장소로 돌아가지 않는다', async ({ page }) => {
  await fakeMap(page)
  const stops = Array.from({ length: 8 }, (_, i) => ({ ...course.stops[0], placeId: `many-${i}`, title: `장소 ${i + 1}`, lng: 127.05 + i * 0.01, start: 600 + i * 80, end: 660 + i * 80, travel: i ? { mode: 'walk', minutes: 10 } : null }))
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops } }))
  await page.goto('/')
  await makeButton(page).click()
  const list = page.getByRole('list', { name: '일정' })
  const chosen = () => list.locator('.node').evaluateAll((all) => all.findIndex((el) => el.getAttribute('aria-pressed') === 'true') + 1)
  const settled = () => page.evaluate(() => new Promise<void>((done) => {
    let [last, same] = [scrollY, 0]
    const look = () => { same = scrollY === last ? same + 1 : 0; last = scrollY; if (same > 15) done(); else requestAnimationFrame(look) }
    look()
  }))
  await page.mouse.move(195, 600)
  for (const [where, number] of [[page.getByRole('region', { name: '지도' }), 5], [list, 6]] as const) {
    await where.getByRole('button', { name: `${number}번 장소 ${number}` }).click()
    await settled()
    expect(await chosen()).toBe(number)
    await page.mouse.move(195, 600)
    await page.mouse.wheel(0, 20)
    await settled()
    expect(await chosen()).toBe(number)
  }
})

test('순서를 바꾼 뒤 스크롤하면 지금 장소가 다시 골라진다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  const list = page.getByRole('list', { name: '일정' })
  const pressed = list.locator('.node[aria-pressed=true]')
  const down = () => page.evaluate(() => new Promise((done) => { scrollBy(0, 10); requestAnimationFrame(() => requestAnimationFrame(done)) }))
  await expect(list).toBeVisible()
  while (await pressed.count() === 0) await down()
  await expect(pressed).toHaveText('1')
  // 화면이 움직이지 않게 접힌 채로 누른다.
  await list.locator('.move').nth(1).evaluate((button: HTMLButtonElement) => button.click())
  await expect(page.getByText('2번으로 옮김: 제주국수')).toBeVisible()
  await down()
  await expect(pressed).toHaveText('1')
})

const [first, second, third] = course.stops
const byKakao = (minutes: number) => ({ minutes, transfers: 0, path: [{ lat: 37.545, lng: 127.056 }] })
const routes = (page: Page, answer: object, status = 200) => page.route('**/api/courses/routes', (route) => route.fulfill({ status, json: answer }))

test('실제 길을 받으면 시간과 지도 선이 바뀌고, 늦으면 시각을 다시 맞춘다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  let kept: { places: object[] } | undefined
  await page.route('**/api/courses/remake', (route) => { kept = route.request().postDataJSON(); return route.fulfill({ status: 503, json: { message: '멈춤' } }) })
  const gap = second.start - first.end
  await routes(page, { routes: [byKakao(gap + 3), null] })
  await page.goto('/')
  await makeButton(page).click()
  const list = page.getByRole('list', { name: '일정' })
  await expect(list.locator('.leg').first()).toHaveText(`걸어서 ${gap + 3}분, 길찾기`)
  await expect(list.locator('.leg').nth(1)).toContainText('약')
  await expect(page.getByText('시각을 다시 맞췄습니다')).toBeVisible()
  await expect(list.locator('.stop').nth(1).locator('time').first()).not.toHaveText(clock(second.start))
  expect(await page.evaluate(() => (window as unknown as { fakePath: number[][] }).fakePath)).toEqual([
    [first.lat, first.lng], [37.545, 127.056], [second.lat, second.lng], [third.lat, third.lng],
  ])
  // 다시 짤 때 받은 길이 AI 쪽으로 가지 않는다.
  await page.getByRole('button', { name: '모두 다시 짜기' }).click()
  await expect(page.getByText('멈춤')).toBeVisible()
  expect(JSON.stringify(kept)).not.toContain('minutes')
})

test('순서를 바꿨다가 되돌리면 받아 둔 길을 다시 그리고, 길을 저장소에 남기지 않는다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  let asked = 0
  await page.route('**/api/courses/routes', (route) => {
    asked++
    return route.fulfill({ json: { routes: route.request().postDataJSON().legs.map(() => byKakao(5)) } })
  })
  await page.goto('/')
  await makeButton(page).click()
  const drawn = () => page.evaluate(() => (window as unknown as { fakePath?: number[][] }).fakePath?.length)
  await expect.poll(drawn).toBe(5)
  const before = asked
  const list = page.getByRole('list', { name: '일정' })
  await list.locator('.move').nth(1).evaluate((button: HTMLButtonElement) => button.click())
  await expect(page.getByText('2번으로 옮김')).toBeVisible()
  await expect.poll(() => asked).toBe(before + 1)
  await expect(list.locator('.leg').filter({ hasText: '약' })).toHaveCount(0)
  await page.evaluate(() => { delete (window as unknown as { fakePath?: number[][] }).fakePath })
  await list.locator('.move').nth(1).evaluate((button: HTMLButtonElement) => button.click())
  await expect.poll(drawn).toBe(5)
  expect(asked).toBe(before + 1)
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toContain('path')
})

test('다시 맞출 수 없으면 빠듯한 구간을 알리고, 길을 받지 못하면 어림값을 둔다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await routes(page, { routes: [byKakao(600), null] })
  await page.goto('/')
  await makeButton(page).click()
  const list = page.getByRole('list', { name: '일정' })
  await expect(list.locator('.leg').first()).toContainText('분 늦음')
  await expect(page.getByText('2번까지 가는 길이 빠듯합니다')).toBeVisible()
  await expect(list.locator('.stop').nth(1).locator('time').first()).toHaveText(clock(second.start))
  await page.unroute('**/api/courses/routes')
  await routes(page, { message: '' }, 503)
  await page.reload()
  await expect(list.locator('.leg').first()).toContainText('약')
  await expect(page.getByText('이동 시간은 거리로 어림한 값입니다.')).toBeVisible()
})

test('브라우저 번역을 켠 채로 실제 길이 늦게 와도 멈추지 않고, 늦는 것을 알린다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  let send = () => {}
  const held = new Promise<void>((resolve) => { send = resolve })
  await page.route('**/api/courses/routes', async (route) => { await held; await route.fulfill({ json: { routes: [byKakao(600), null] } }) })
  await page.goto('/')
  await makeButton(page).click()
  const leg = page.getByRole('list', { name: '일정' }).locator('.leg').first()
  await expect(leg).toContainText('약')
  await translate(page)
  send()
  await expect(leg).toHaveText(/걸어서 .*, \d+분 늦음, 길찾기/)
  await expect(page.getByText('카카오맵에서 찾은 길 기준입니다.')).toBeVisible()
})

test('지도가 늦게 떠도 먼저 고른 번호가 강조된다', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**://dapi.kakao.com/**', async (route) => { await held; await route.fulfill({ contentType: 'text/javascript', body: FAKE_SDK }) })
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  await page.getByRole('list', { name: '일정' }).getByRole('button', { name: '2번 성수연방' }).click()
  release()
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button', { name: '2번 성수연방' })).toHaveAttribute('aria-pressed', 'true')
})

test('만드는 중에 여러 번 눌러도 요청은 한 번만 간다', async ({ page }) => {
  await blockMap(page)
  let count = 0
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/api/courses', async (route) => { count += 1; await held; await route.fulfill({ json: course }) })
  await page.goto('/')
  await expect(makeButton(page)).toBeEnabled()
  await makeButton(page).evaluate((button: HTMLButtonElement) => { button.click(); button.click() })
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: '만들고' })).toContainText('만들고 있습니다')
  await page.getByLabel('바라는 점').press('Enter')
  release()
  await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeVisible()
  expect(count).toBe(1)
})

test('지도가 안 떠도 일정은 보이고 순서를 바꿀 수 있다', async ({ page }) => {
  await blockMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  await expect(page.getByText('지도를 불러오지 못했습니다')).toBeVisible()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(3)
  await items.nth(0).locator('summary').click()
  for (const i of [1, 2]) {
    await page.getByRole('button', { name: '제주국수 뒤로' }).click()
    await expect(items.nth(i)).toContainText('제주국수')
  }
})

test('지도가 안 뜨면 새로 고치지 않고 다시 불러온다', async ({ page }) => {
  await page.clock.install()
  // 실제 SDK처럼, 나머지 파일을 받다 멈춘 것이 남아 있으면 다시 넣어도 아무 일도 하지 않는다.
  let body = 'window.kakao = window.daum = { maps: { load() {} } }'
  await page.route('**://dapi.kakao.com/**', (route) => (body ? route.fulfill({ contentType: 'text/javascript', body }) : route.abort()))
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  await expect(page.getByText('지도를 불러오고 있습니다.')).toBeVisible()
  await page.clock.runFor(10_000)
  const again = page.getByRole('button', { name: '지도 다시 불러오기' })
  body = ''
  await again.press('Enter')
  await expect(page.getByText('지도를 불러오지 못했습니다')).toBeVisible()
  await expect(again).toHaveAttribute('aria-disabled', 'false')
  await expect(again).toBeFocused()
  body = `if (!window.kakao && !window.daum) { ${FAKE_SDK} }`
  await again.press('Enter')
  const map = page.getByRole('region', { name: '지도' })
  await expect(map.locator('.node')).toHaveCount(3)
  await expect(map).toBeFocused()
  await expect(again).toHaveCount(0)
})

test('키보드만으로 만들 수 있다', async ({ page }) => {
  await blockMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await page.getByRole('radio', { name: '서남' }).focus()
  await page.keyboard.press('ArrowRight') // 마지막 권역에서 처음으로 돌아온다
  await expect(page.getByRole('radio', { name: '도심' })).toBeChecked()
  await expect(page.getByRole('radio', { name: '종로' })).toBeChecked()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: '종로' })).toBeFocused()
  await expect(makeButton(page)).toBeEnabled()
  for (let i = 0; i < 20 && !(await makeButton(page).evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: '종로 하루코스' })).toBeFocused()
})

test('권역을 바꾸면 그 권역의 동네가 나오고, 바로 만들어도 그 동네로 만든다', async ({ page }) => {
  await blockMap(page)
  let sent: Record<string, unknown> = {}
  await page.route('**/api/courses', (route) => { sent = route.request().postDataJSON(); return route.fulfill({ json: course }) })
  await page.goto('/')
  const areas = page.getByRole('group', { name: '동네' })
  await expect(areas.getByRole('radio', { name: '성수' })).toBeChecked()
  const transit = page.getByText('대중교통으로 이동하는 곳이 있을 수 있습니다')
  await expect(transit).toHaveCount(0)
  await areas.getByRole('radio', { name: '상봉' }).check()
  await expect(page.locator('form').getByRole('status').filter({ hasText: '대중교통으로' })).toBeVisible()

  for (const [region, first, count] of [['서북', '홍대', 4], ['동북', '성북', 4], ['강남', '강남', 8], ['서남', '여의도', 8]] as const) {
    await page.getByRole('group', { name: '권역' }).getByRole('radio', { name: region }).check()
    await expect(areas.getByRole('radio')).toHaveCount(count)
    await expect(areas.getByRole('radio', { name: first })).toBeChecked()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  }
  await areas.getByRole('radio', { name: '가산' }).check()
  await expect(page.getByText('카페가 적은 동네입니다')).toBeVisible()
  await page.getByRole('group', { name: '권역' }).getByRole('radio', { name: '도심' }).check()
  await expect(areas.getByRole('radio')).toHaveCount(7)
  await expect(areas.getByRole('radio', { name: '성수' })).toHaveCount(0)
  await expect(transit).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await makeButton(page).click()
  await expect(page.getByRole('heading', { name: '종로 하루코스' })).toBeFocused()
  expect(sent).toMatchObject({ areaId: 'jongno' })

  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await page.getByRole('group', { name: '권역' }).getByRole('radio', { name: '서남' }).check()
  await makeButton(page).click()
  await expect(page.getByRole('heading', { name: '여의도 하루코스' })).toBeFocused()
  expect(sent).toMatchObject({ areaId: 'yeouido' })
})

test('서버가 거절한 이유와 연결 실패를 알려 주고, 다시 만들 수 있다', async ({ page }) => {
  await blockMap(page)
  await page.goto('/')
  for (const name of ['맛집', '카페']) await page.getByRole('checkbox', { name }).uncheck()
  await makeButton(page).click() // 실제 API가 답한다
  const alert = page.locator('form').getByRole('alert')
  await expect(alert).toHaveText('취향을 하나 이상 골라 주세요', { timeout: 20_000 }) // 개발 서버가 API를 처음 컴파일한다
  await page.route('**/api/courses', (route) => route.abort())
  await makeButton(page).click()
  await expect(alert).toHaveText('코스를 만들지 못했습니다. 연결을 확인하고 다시 눌러 주세요.')
  await page.unroute('**/api/courses')
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops: [] } }))
  await makeButton(page).click()
  await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeFocused()
  await expect(page.getByRole('list', { name: '일정' })).toHaveCount(0)
})

test('브라우저 글자를 두 배로 키워도 잘리지 않고, 지도는 위에 붙어 있다', async ({ playwright, baseURL }) => {
  const browser = await playwright.chromium.launch({ args: ['--blink-settings=defaultFontSize=32'] })
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px')
  await page.getByRole('group', { name: '권역' }).getByRole('radio', { name: '강남' }).check()
  await page.getByRole('radio', { name: '압구정로데오' }).check()
  const names = await page.locator('.station span').evaluateAll((all) => all.map((el) => {
    const { left, right, top, height } = el.getBoundingClientRect()
    return { left, right, top, lines: Math.round(height / parseFloat(getComputedStyle(el).lineHeight)) }
  }))
  names.forEach((a, i) => {
    expect(a.lines).toBe(1)
    for (const b of names.slice(i + 1)) expect(a.top === b.top && a.left < b.right && b.left < a.right).toBe(false)
  })
  expect((await page.getByLabel('시작하는 시각').boundingBox())!.width).toBeGreaterThan(250)
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 390)
  expect(await fits()).toBe(true)
  await makeButton(page).click()
  await expect(page.getByRole('region', { name: '지도' })).toHaveCSS('position', 'sticky')
  expect(await fits()).toBe(true)
  expect((await page.locator('.made p').boundingBox())!.width).toBeGreaterThan(250) // 긴 동네 이름이 날짜를 밀어내지 않는다
  await browser.close()
})

test('가로로 눕힌 휴대폰에서는 지도가 일정을 가리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  // 제목으로 초점이 갈 때 맨 위로 돌아가므로 기다렸다 내린다.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.getByRole('heading', { name: '성수연방' }).evaluate((el) => el.scrollIntoView())
  const map = (await page.getByRole('region', { name: '지도' }).boundingBox())!
  expect(map.y + map.height).toBeLessThanOrEqual(0)
})

test('누르는 순간 버튼이 반응한다', async ({ page }) => {
  await page.goto('/')
  await makeButton(page).hover()
  await expect(makeButton(page)).toHaveCSS('opacity', '1')
  await expect(makeButton(page)).not.toHaveCSS('background-image', 'none')
  await page.mouse.down()
  await expect(makeButton(page)).toHaveCSS('opacity', '0.6')
})

test('겹치는 핀은 하나로 묶이고, 누를 때마다 다음 장소를 고른다', async ({ page }) => {
  // 화면이 움직이는 동안 누르면 Playwright가 맨 위나 맨 아래로 스크롤하기도 해서, 고른 곳이 바뀐다.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => { Object.assign(window, { fakeScale: 10_000 }) }) // 1번과 2번은 26px 떨어지고, 3번은 멀다
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops: course.stops.map((each, i) => (i === 2 ? { ...each, lng: 127.07 } : each)) } }))
  await page.goto('/')
  await makeButton(page).click()
  const map = page.getByRole('region', { name: '지도' })
  const list = page.getByRole('list', { name: '일정' })
  const both = map.getByRole('button', { name: '1·2번 제주국수, 성수연방' })
  await expect(map.getByRole('button')).toHaveCount(2)
  await expect(both).toHaveText('1·2')
  for (const name of ['1번 제주국수', '2번 성수연방', '1번 제주국수']) {
    await both.click()
    await expect(list.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
    await expect(map.getByRole('status')).toHaveText(name)
  }
  // 확대하면 풀리고, 고른 번호는 그대로다.
  await map.locator('> div').evaluate((el) => { Object.assign(window, { fakeScale: 100_000 }); el.dispatchEvent(new Event('zoom_changed')) })
  await expect(map.getByRole('button')).toHaveCount(3)
  await expect(map.getByRole('button', { name: '1번 제주국수' })).toHaveAttribute('aria-pressed', 'true')
})

test('움직이는 사이 목록이 밀리고 화면이 멈칫해도 고른 장소는 풀리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await open(page)
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button')).toHaveCount(1)
  await page.evaluate(async () => {
    const ended = new Promise((done) => window.addEventListener('scrollend', done, { once: true }))
    document.querySelector<HTMLElement>('.map .node')!.click()
    await new Promise((done) => setTimeout(done, 40))
    document.querySelector<HTMLElement>('.result-head')!.style.paddingBottom = '3rem'
    const until = performance.now() + 500
    while (performance.now() < until);
    await ended
    await new Promise((done) => setTimeout(done, 100))
  })
  await expect(page.getByRole('list', { name: '일정' }).getByRole('button', { name: '1번 제주국수' })).toHaveAttribute('aria-pressed', 'true')
})

test('핀을 누르면 목록이 부드럽게 움직이고, 동작 줄이기를 켜면 바로 옮긴다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  for (const [reducedMotion, smooth] of [['no-preference', true], ['reduce', false]] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.goto('/')
    if (!smooth) await page.getByRole('button', { name: '조건 바꾸기' }).click()
    await makeButton(page).click()
    await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeFocused()
    await page.evaluate(() => {
      const seen = new Set<number>()
      Object.assign(window, { seen })
      window.addEventListener('scroll', () => seen.add(scrollY))
    })
    await page.getByRole('region', { name: '지도' }).getByRole('button', { name: '3번' }).click()
    await expect(page.getByRole('list', { name: '일정' }).getByRole('listitem').nth(2)).toBeInViewport({ ratio: 0.9 })
    const steps = await page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size)
    if (smooth) expect(steps).toBeGreaterThan(2)
    else expect(steps).toBe(1)
  }
})

test('만들기 버튼은 첫 화면부터 보이고, 초점이 간 칸을 가리지 않으며, 기다리는 동안 그만두기가 보인다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', () => {})
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const inView = (name: string) => expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  await inView('코스 만들기')
  await otherDay(page)
  await openMore(page)
  await page.getByRole('radio', { name: '성수' }).focus()
  const reach = async (label: string) => {
    const field = page.getByLabel(label)
    for (let i = 0; i < 12 && !(await field.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab')
    await expect(field).toBeFocused()
    const { bottom, cover } = await field.evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, cover: document.querySelector('.submit')!.getBoundingClientRect().top }))
    expect(bottom, label).toBeLessThanOrEqual(cover)
  }
  const fields = ['날짜', '시작하는 시각', '끝나는 시각', '카페', '장소 이름', '바라는 점']
  for (const label of fields) await reach(label)
  // 판 바로 위에 있는 칸에서 Enter로 만든다. 판이 높아져도 그 칸은 위에 남는다.
  await page.getByLabel('바라는 점').evaluate((el) => el.scrollIntoView({ block: 'end' }))
  await page.keyboard.press('Enter')
  await inView('그만두기')
  await expect.poll(() => page.evaluate(() => {
    const { top, bottom } = document.activeElement!.getBoundingClientRect()
    return top >= 0 && bottom <= document.querySelector('.submit')!.getBoundingClientRect().top
  })).toBe(true)
  await page.getByRole('button', { name: '그만두기' }).click()
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('button', { name: '코스 만들기' }).click()
  await inView('그만두기')
  // 기다리는 동안에는 붙어 있는 판이 더 높다.
  await page.getByRole('radio', { name: '성수' }).focus()
  for (const label of fields) await reach(label)
})

test('브라우저 글자를 두 배로 키우면 만들기 버튼이 화면에 붙어 양식을 가리지 않는다', async ({ page }) => {
  await fakeMap(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
  await page.goto('/')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px')
  await expect(page.locator('.submit')).toHaveCSS('position', 'static')
})

test('지도는 화면의 4분의 1만 가리고, 번호와 카카오맵 링크는 44px까지 눌린다', async ({ page }) => {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await makeButton(page).click()
  expect((await page.getByRole('region', { name: '지도' }).boundingBox())!.height).toBeCloseTo(844 / 4, 0)
  const first = page.getByRole('list', { name: '일정' }).getByRole('listitem').first()
  await first.locator('summary').click()
  expect((await first.getByRole('link', { name: '제주국수 카카오맵에서 보기' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const reach = await first.getByRole('button', { name: '1번 제주국수' }).evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    const [x, y] = [(left + right) / 2, (top + bottom) / 2]
    return [[x - 21.5, y], [x + 21.5, y], [x, y - 21.5], [x, y + 21.5]].map(([px, py]) => document.elementFromPoint(px, py) === el)
  })
  expect(reach).toEqual([true, true, true, true])
})

test('첫 화면에서 AI가 짠다고 알리고, 바닥글 링크는 누르기 쉽다', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.lead')).toContainText('AI가')
  expect((await page.getByRole('link', { name: '개인정보 안내' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

test('시작 시각에 맞춰 만들 수 있는 끝 시각만 나온다', async ({ page }) => {
  await page.goto('/')
  const [start, end] = [page.getByLabel('시작하는 시각'), page.getByLabel('끝나는 시각')]
  const ends = async () => { const all = await end.locator('option').allTextContents(); return [all[0], all.at(-1)] }
  await expect(start.locator('option').last()).toHaveText('21:00')
  await start.selectOption('13:00') // 그대로 되면 끝 시각을 건드리지 않는다
  await expect(end).toHaveValue(String(19 * 60))
  await start.selectOption('19:00')
  await expect(end).toHaveValue(String(22 * 60))
  expect(await ends()).toEqual(['22:00', '24:00'])
  await end.selectOption('24:00')
  await start.selectOption('10:00')
  await expect(end).toHaveValue(String(22 * 60))
  expect(await ends()).toEqual(['13:00', '22:00'])
})

test('오늘을 고르면 지난 시각이 빠지고, 너무 늦었으면 다른 날을 고르게 한다', async ({ page }) => {
  await page.goto('/')
  const date = page.getByLabel('날짜')
  const today = (await date.getAttribute('min'))!
  const later = await date.inputValue()
  await otherDay(page)
  const start = page.getByLabel('시작하는 시각')
  const late = page.getByText('오늘은 남은 시간이 모자랍니다. 다른 날을 골라 주세요.')
  await page.clock.setFixedTime(`${today}T15:10:00+09:00`)
  await date.fill(today)
  await expect(start.locator('option').first()).toHaveText('15:30')
  await expect(start).toHaveValue(String(15.5 * 60))
  await expect(late).toHaveCount(0)
  await date.fill(later)
  await expect(start.locator('option').first()).toHaveText('10:00')
  await expect(start).toHaveValue(String(12 * 60)) // 고른 시각이 돌아온다
  await expect(page.getByLabel('끝나는 시각')).toHaveValue(String(19 * 60))
  await date.fill(today)
  await page.clock.setFixedTime(`${today}T16:10:00+09:00`)
  await makeButton(page).click()
  const alert = page.locator('form').getByRole('alert')
  await expect(alert).toContainText('이미 지난 시각이라')
  await expect(start).toHaveValue(String(16.5 * 60))
  await date.fill(later)
  await page.clock.setFixedTime(`${today}T21:10:00+09:00`)
  await date.fill(today)
  await expect(late).toBeVisible()
  await makeButton(page).click()
  await expect(alert).toHaveText('오늘은 남은 시간이 모자랍니다. 다른 날을 골라 주세요.')
  await date.fill(later)
  await expect(late).toHaveCount(0)
})

test('기다리다 그만두고 다시 만들 수 있다', async ({ page }) => {
  await fakeMap(page)
  let count = 0
  await page.route('**/api/courses', async (route) => { count += 1; if (count > 1) await route.fulfill({ json: course }) })
  await page.goto('/')
  await makeButton(page).click()
  await page.getByRole('button', { name: '그만두기' }).click()
  await expect(page.locator('form').getByRole('status').filter({ hasText: '그만두었습니다' })).toBeVisible()
  await expect(page.locator('form').getByRole('alert')).toBeEmpty()
  await expect(makeButton(page)).toBeFocused()
  await expect(page.getByRole('button', { name: '그만두기' })).toHaveCount(0)
  await makeButton(page).click()
  await expect(page.getByRole('heading', { name: '성수 하루코스' })).toBeFocused()
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(page.getByText('그만두었습니다')).toHaveCount(0)
})

test('어두운 화면에서도 글자가 읽히고, 지도 위의 핀은 밝은 색을 쓴다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: course }))
  await page.goto('/')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 23, 42)')
  const contrasts = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    const light = (name: string) => {
      const hex = style.getPropertyValue(name).trim()
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return ['--ink', '--muted', '--line', '--unsure', '--error'].flatMap((text) => ['--board', '--platform'].map((back) => (light(text) + 0.05) / (light(back) + 0.05)))
  })
  expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5)
  await makeButton(page).click()
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button', { name: '1번' })).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('화면이 준비되기 전에 만들기를 눌러도 고른 것이 남고, 그대로 만든다', async ({ page }) => {
  await fakeMap(page)
  let sent: Record<string, unknown> = {}
  await page.route('**/api/courses', (route) => { sent = route.request().postDataJSON(); return route.fulfill({ json: course }) })
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_next/static/**/*.js*', async (route) => { await held; await route.continue() })
  await page.goto('/', { waitUntil: 'commit' })
  await page.getByRole('radio', { name: '건대' }).check()
  await page.getByLabel('시작하는 시각').selectOption('14:00')
  await page.getByLabel('끝나는 시각').selectOption('20:00')
  await page.getByRole('checkbox', { name: '쇼핑' }).check()
  await openMore(page)
  await page.getByLabel('바라는 점').fill('조용한 곳')
  await page.getByLabel('바라는 점').press('Enter')
  await makeButton(page).click({ force: true })
  release()
  await makeButton(page).click()
  await expect(page.getByRole('heading', { name: '건대 하루코스' })).toBeFocused()
  expect(new URL(page.url()).search).toBe('')
  expect(sent).toMatchObject({ start: 14 * 60, end: 20 * 60, tastes: ['shopping', 'food', 'cafe'], note: '조용한 곳' })
})

test('예시 코스는 고른 동네로 바로 보여 주고, 돌아오면 고른 조건이 남는다', async ({ page }) => {
  await fakeMap(page)
  let asked = ''
  await page.route('**/api/courses/sample/**', (route) => {
    asked = route.request().url()
    return route.fulfill({ json: { ...course, source: 'sample', notice: 'AI 없이 미리 골라 둔 곳으로 짠 예시 코스를 보여 드립니다.' } })
  })
  await page.goto('/')
  await page.getByRole('radio', { name: '건대' }).check()
  await openMore(page)
  await page.getByLabel('바라는 점').fill('조용한 곳')
  await page.getByRole('button', { name: '예시 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '건대 하루코스' })).toBeFocused()
  await expect(page.getByText('AI 없이 미리 골라 둔 곳으로 짠 예시 코스를 보여 드립니다.')).toBeVisible()
  expect(asked).toMatch(/\/api\/courses\/sample\/konkuk\/\d{4}-\d\d-\d\d$/)
  await page.getByRole('button', { name: '조건 바꾸기' }).click()
  await expect(page.getByRole('radio', { name: '건대' })).toBeChecked()
  await expect(page.getByLabel('바라는 점')).toHaveValue('조용한 곳')
})

test('예시 코스를 받지 못하면 이유를 알리고 다시 누를 수 있다', async ({ page }) => {
  await page.route('**/api/courses/sample/**', (route) => route.fulfill({ status: 503, json: { message: '지금은 예시 코스를 볼 수 없습니다. 잠시 뒤 다시 눌러 주세요.' } }))
  await page.goto('/')
  await page.getByRole('button', { name: '예시 보기' }).click()
  await expect(page.getByText('지금은 예시 코스를 볼 수 없습니다. 잠시 뒤 다시 눌러 주세요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '예시 보기' })).toBeEnabled()
})

test('정보가 다르면 까닭을 골라 알리고, 실패하면 다시 고를 수 있다. 내 팝업에는 없다', async ({ page }) => {
  await fakeMap(page)
  const [first, second] = course.stops
  await page.route('**/api/courses', (route) => route.fulfill({ json: { ...course, stops: [first, { ...second, taste: 'popup' }] } }))
  const sent: unknown[] = []
  await page.route('**/api/reports', (route) => {
    sent.push(route.request().postDataJSON())
    return sent.length === 1 ? route.fulfill({ status: 503, json: { message: '지금은 알릴 수 없습니다. 잠시 뒤 다시 눌러 주세요.' } }) : route.fulfill({ status: 204 })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '코스 만들기' }).click()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(2)
  await items.locator('details').evaluateAll((all: HTMLDetailsElement[]) => all.forEach((el) => { el.open = true }))
  const open = items.nth(0).getByRole('button', { name: `${first.title} 정보가 달라요` })
  await open.click()
  await items.nth(0).getByRole('button', { name: '영업시간이 달라요' }).click()
  await expect(items.nth(0)).toContainText('지금은 알릴 수 없습니다.')
  await items.nth(0).getByRole('button', { name: '문을 닫았어요' }).click()
  await expect(items.nth(0)).toContainText('알려 주셔서 고맙습니다.')
  await expect(items.nth(0).getByRole('button', { name: '문을 닫았어요' })).toHaveCount(0)
  await expect(open).toBeFocused()
  expect(sent).toEqual([{ placeId: first.placeId, kind: 'hours' }, { placeId: first.placeId, kind: 'closed' }])
  await expect(items.nth(1).getByRole('button', { name: /정보가 달라요/ })).toHaveCount(0)

  // 답을 기다리는 동안에는 닫히거나 두 번 보내지 않고, 그 사이 옮긴 초점을 빼앗지 않는다.
  let answer = () => {}
  await page.route('**/api/reports', async (route) => {
    sent.push(route.request().postDataJSON())
    await new Promise<void>((resolve) => { answer = resolve })
    await route.fulfill({ status: 204 })
  })
  await open.click()
  await items.nth(0).getByRole('button', { name: '위치가 달라요' }).click()
  await expect(items.nth(0)).toContainText('보내고 있습니다.')
  await open.click({ force: true })
  await items.nth(0).getByRole('button', { name: '문을 닫았어요' }).click({ force: true })
  await items.nth(1).locator('summary').focus()
  await expect.poll(() => sent.length).toBe(3)
  answer()
  await expect(items.nth(0)).toContainText('알려 주셔서 고맙습니다.')
  await expect(items.nth(1).locator('summary')).toBeFocused()
  expect(sent).toHaveLength(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 390)).toBe(true)
})

test('위의 다시 짜기는 횟수 안내가 있는 버튼으로 데려가기만 한다', async ({ page }) => {
  let remade = 0
  await page.route('**/api/courses/remake', (route) => { remade += 1; return route.abort() })
  await open(page)
  await expect(page.getByRole('button', { name: '모두 다시 짜기' })).not.toBeInViewport()
  await page.getByRole('button', { name: '다시 짜기', exact: true }).click()
  await expect(page.getByRole('button', { name: '모두 다시 짜기' })).toBeFocused()
  await expect(page.getByText('하루 5번 중 1번을 씁니다.')).toBeInViewport()
  expect(remade).toBe(0)
})
