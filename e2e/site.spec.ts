import { devices, expect, type Page, test } from '@playwright/test'
import { PRIVACY_EMAIL, SITE_URL } from '../src/lib/site'
import { open, openLogin, said } from './course-fixture'

test('없는 주소는 404로 알리고 코스 만들기로 보낸다', async ({ page }) => {
  expect((await page.goto('/none'))?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: '없는 화면입니다' })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: '코스 만들기' }).click()
  await expect(page.getByRole('button', { name: '코스 만들기' })).toBeVisible()
})

test('바닥글에서 약관과 개인정보 안내를 열고, 문의는 GitHub 이슈로 간다', async ({ page }) => {
  await page.goto('/')
  const footer = page.getByRole('contentinfo')
  await expect(footer.getByRole('link', { name: '문의' })).toHaveAttribute('href', 'https://github.com/xoxoworld/harucourse/issues')
  await footer.getByRole('link', { name: '이용약관' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '이용약관' })).toBeVisible()
  const mail = page.getByRole('main').getByRole('link', { name: PRIVACY_EMAIL })
  await expect(mail).toHaveAttribute('href', `mailto:${PRIVACY_EMAIL}`)
  await footer.getByRole('link', { name: '개인정보 안내' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '개인정보 안내' })).toBeVisible()
  await expect(mail).toHaveAttribute('href', `mailto:${PRIVACY_EMAIL}`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 390)).toBe(true)
})

test('Tab을 처음 누르면 본문 바로가기가 나오고, 누르면 메뉴를 건너뛴다', async ({ page }) => {
  for (const path of ['/', '/courses', '/terms']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const skip = page.getByRole('link', { name: '본문 바로가기' })
    await expect(skip).not.toBeInViewport()
    await page.keyboard.press('Tab')
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.locator('main :focus')).toHaveCount(1)
  }
})

test('화면 안의 링크를 쓴 뒤 다른 화면에 다녀와도 앞 화면으로 돌아온다', async ({ page }) => {
  const courses = page.getByRole('heading', { level: 1, name: '내 코스' })
  for (const name of ['본문 바로가기', '코스 만들기']) {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name, exact: true }).press('Enter')
    await expect(page).toHaveURL(/\/#/)
    await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '내 코스' }).click()
    await expect(courses).toBeVisible()
    await page.goBack()
    await expect(page.locator('.form')).toBeVisible()
    await expect(courses).toBeHidden()
  }
})

test('새 창으로 열리는 링크는 그렇다고 알린다', async ({ page }) => {
  await open(page)
  const links = page.locator('a[target=_blank]')
  expect(await links.count()).toBeGreaterThan(5)
  for (const link of await links.all()) await expect(link).toHaveAccessibleName(/새 창$/)
  // 카카오맵은 로고 링크를 스스로 그린다. 거기에는 화살표를 덧그리지 않는다.
  const logo = await page.locator('.map > div').first().evaluate((el) => getComputedStyle(el.appendChild(Object.assign(document.createElement('a'), { target: '_blank' })), '::after').content)
  expect(logo).toBe('none')
})

test('검색 로봇에게 공개할 화면만 알린다', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text()
  for (const path of ['/api/', '/courses', '/popups']) expect(robots).toContain(`Disallow: ${path}`)
  expect(robots).not.toContain('Disallow: /s')
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap.match(/<loc>[^<]*/g)).toEqual([`<loc>${SITE_URL}/`, `<loc>${SITE_URL}/terms`, `<loc>${SITE_URL}/privacy`])
})

test('보안 헤더를 켠 채로 지도와 코스가 나오고, 정하지 않은 곳의 스크립트는 막는다', async ({ page }) => {
  const blocked: string[] = []
  await page.exposeFunction('sawBlocked', (uri: string) => blocked.push(uri))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (event) => (window as unknown as { sawBlocked: (uri: string) => void }).sawBlocked(event.blockedURI)))
  await open(page)
  await expect(page.getByRole('region', { name: '지도' }).getByRole('button').first()).toBeVisible()
  expect(blocked).toEqual([])
  const headers = (await page.request.get('/')).headers()
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'permissions-policy': 'geolocation=(), camera=(), microphone=()' })
  await page.evaluate(() => { document.head.append(Object.assign(document.createElement('script'), { src: 'https://example.com/a.js' })) })
  await expect.poll(() => blocked).toEqual(['https://example.com/a.js'])
})

test('위쪽 막대색은 밝은 화면에서도 어두운 화면에서도 바탕색과 같다', async ({ page }) => {
  await page.goto('/')
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const bar = page.locator('meta[name=theme-color]').and(page.locator(`[media*=${colorScheme}]`))
    const color = await page.evaluate((value) => {
      document.body.style.setProperty('--bar', value)
      document.body.style.outlineColor = 'var(--bar)'
      return getComputedStyle(document.body).outlineColor
    }, await bar.getAttribute('content'))
    await expect(page.locator('body')).toHaveCSS('background-color', color)
  }
})

test.describe('아이폰의 글자 크기 설정', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent, viewport: { width: 393, height: 659 } })

  // 애플 글꼴의 크기는 아이폰만 안다. 크기를 재는 요소에 아이폰이 답할 값을 넣는다.
  const answer = (px: number) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`html > i { font-size: ${px}px !important }`)
    document.adoptedStyleSheets = [sheet]
  }
  const rem = (page: Page) => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * 10) / 10)
  /** 붙어 있는 막대가 가리는 높이. 화면 높이가 1이다. */
  const covered = (page: Page) => page.evaluate(() => ['.menu', '.submit', '.map', '.said'].reduce((sum, name) => {
    const el = document.querySelector(name)
    return sum + (el?.checkVisibility() && /fixed|sticky/.test(getComputedStyle(el).position) ? el.getBoundingClientRect().height : 0)
  }, 0) / innerHeight)

  test('키운 만큼 커지고, 기본이거나 더 작으면 그대로다', async ({ page }) => {
    await page.addInitScript(answer, 28)
    await page.goto('/')
    expect(await rem(page)).toBe(26.4)
    await page.getByRole('link', { name: '내 코스' }).click()
    await expect(page.getByRole('heading', { level: 1, name: '내 코스' })).toBeVisible()
    expect(await rem(page)).toBe(26.4)
    // 앱을 켜 둔 채 설정을 바꾸고 돌아온다.
    for (const [size, root] of [[17, 16], [23, 21.6], [14, 16]] as const) {
      await page.evaluate(answer, size)
      await expect.poll(() => rem(page)).toBe(root)
    }
  })

  test('가장 크게 키우면 두 배에서 멈추고, 넘치거나 붙은 막대가 화면을 다 가리지 않는다', async ({ page }) => {
    await page.addInitScript(answer, 53)
    await page.goto('/')
    expect(await rem(page)).toBe(32)
    const outside = () => page.locator('main :not(.unseen, .map *)').evaluateAll((all) => all.filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.outerHTML.slice(0, 80)))
    expect(await outside()).toEqual([])
    expect(await covered(page)).toBeLessThan(0.15)
    await openLogin(page)
    expect((await page.getByRole('dialog', { name: '로그인' }).boundingBox())!.y).toBeGreaterThanOrEqual(0)
    await open(page)
    // 사진 옆에서 "맛/집"처럼 한 글자씩 끊기지 않는다.
    expect((await page.locator('.kind').first().boundingBox())!.height).toBeLessThan(60)
    await page.getByRole('button', { name: /뒤로$/ }).first().click()
    await expect(said(page)).not.toBeEmpty()
    expect(await outside()).toEqual([])
    expect(await covered(page)).toBeLessThan(0.65)
  })
})

test('글 속이 아니라 홀로 놓인 링크는 44px까지 눌린다', async ({ page }) => {
  for (const [path, name] of [['/terms', '코스 만들기'], ['/privacy', '코스 만들기'], ['/courses/none', '내 코스 목록'], ['/popups/new', '내 팝업 목록']]) {
    await page.goto(path)
    expect((await page.getByRole('main').getByRole('link', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  expect((await page.getByRole('contentinfo').getByRole('link', { name: '문의' }).boundingBox())!.width).toBeGreaterThanOrEqual(44)
})

test('첫 화면은 한글 글꼴을 조각조각 받지 않는다. 늘었으면 scripts/subset-fonts.mts를 돌린다', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', (request) => { if (request.resourceType() === 'font') fonts.push(request.url()) })
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  expect(fonts.length).toBeGreaterThan(0)
  expect(fonts.length).toBeLessThanOrEqual(6)
})
