import { expect, test } from '@playwright/test'
import { PRIVACY_EMAIL, SITE_URL } from '../src/lib/site'
import { open } from './course-fixture'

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

test('글 속이 아니라 홀로 놓인 링크는 44px까지 눌린다', async ({ page }) => {
  for (const [path, name] of [['/terms', '코스 만들기'], ['/privacy', '코스 만들기'], ['/courses/none', '내 코스 목록'], ['/popups/new', '내 팝업 목록']]) {
    await page.goto(path)
    expect((await page.getByRole('main').getByRole('link', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  expect((await page.getByRole('contentinfo').getByRole('link', { name: '문의' }).boundingBox())!.width).toBeGreaterThanOrEqual(44)
})
