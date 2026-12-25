import { expect, test, type Page } from '@playwright/test'
import { signIn } from '../test/setup/auth'
import { openLogin } from './course-fixture'

const menu = (page: Page) => page.getByRole('navigation', { name: '계정' })

test('로그인하지 않으면 구글 로그인 버튼이 있고, 누르면 구글로 간다', async ({ page }) => {
  await page.route('https://accounts.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '구글' }))
  await page.goto('/')
  await expect(page.getByRole('button', { name: '코스 만들기' })).toBeVisible()
  await openLogin(page)
  await expect(page.getByRole('dialog', { name: '로그인' })).toContainText('만 14세 이상만 로그인할 수 있습니다.')
  await expect(page.getByRole('dialog', { name: '로그인' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(menu(page).getByRole('button', { name: '로그인', exact: true })).toBeFocused()
  await openLogin(page)
  await page.getByRole('button', { name: '구글로 로그인' }).click()
  await expect(page).toHaveURL(/accounts\.google\.com/)
})

test('로그인 창이 열려 있으면 초점도 스크롤도 뒤 화면으로 가지 않고, 바깥을 누르면 닫힌다', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await openLogin(page)
  const dialog = page.getByRole('dialog', { name: '로그인' })
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement!.closest('dialog, body')?.matches('dialog') || document.activeElement === document.body), `Tab ${i + 1}번`).toBe(true)
  }
  await page.mouse.move(195, 40)
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.mouse.click(195, 40)
  await expect(dialog).toBeHidden()
})

test('로그인 창을 연 채 뒤로 가면 창이 닫힌다', async ({ page }) => {
  await page.goto('/terms')
  await page.getByRole('link', { name: '하루코스', exact: true }).click()
  await expect(page).toHaveURL('/')
  await openLogin(page)
  await page.goBack()
  await expect(page).toHaveURL('/terms')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('화면이 준비되기 전에도 로그인 창이 열리고 닫힌다', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/_next/static/**/*.js*', async (route) => { await held; await route.continue().catch(() => {}) })
  await page.goto('/', { waitUntil: 'commit' })
  await openLogin(page)
  await page.getByRole('dialog', { name: '로그인' }).getByRole('button', { name: '닫기' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  release()
})

test('로그인하면 이름과 내 코스가 보이고, 로그아웃할 수 있다', async ({ page, context }) => {
  const { cookies } = await signIn('이름이아주아주아주긴사용자입니다정말로')
  await context.addCookies(cookies)
  await page.goto('/')
  await expect(menu(page)).toContainText('이름이아주아주아주긴사용자입니다정말로')
  await expect(page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '내 코스' })).toHaveAttribute('href', '/courses')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await menu(page).getByRole('button', { name: '로그아웃' }).click()
  await expect(menu(page).getByRole('button', { name: '로그인', exact: true })).toBeVisible()
})

test('개인정보 안내에서 두 번 눌러 탈퇴한다', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '개인정보 안내' }).click()
  await expect(page.getByRole('heading', { name: '개인정보 안내' })).toBeVisible()
  for (const text of ['이름과 이메일', '저장한 코스', '저장하지 않습니다', '구글의 AI']) await expect(page.getByRole('main')).toContainText(text)
  await expect(page.getByRole('button', { name: '탈퇴' })).toHaveCount(0)

  const { cookies } = await signIn()
  await context.addCookies(cookies)
  await page.reload()
  await page.getByRole('button', { name: '탈퇴', exact: true }).click()
  await expect(page.getByRole('button', { name: '그만두기' })).toBeVisible()
  await page.getByRole('button', { name: '모두 지우고 탈퇴' }).click()
  await expect(page).toHaveURL('/')
  await expect(menu(page).getByRole('button', { name: '로그인', exact: true })).toBeVisible()
})

test('카카오톡 안에서는 구글로 보내지 않고 다른 브라우저를 안내한다', async ({ browser }) => {
  const page = await browser.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36 KAKAOTALK 11.2.0' })
  await page.goto('/')
  await openLogin(page)
  await page.getByRole('button', { name: '구글로 로그인' }).click()
  await expect(page.getByText('이 화면에서는 구글 로그인이 되지 않습니다. 메뉴에서 다른 브라우저로 열어 주세요.')).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.close()
})

test('연결이 끊기면 로그아웃과 탈퇴가 안 됐다고 말한다', async ({ page, context }) => {
  await context.addCookies((await signIn()).cookies)
  await page.route(/\/api\/auth\/(sign-out|delete-user)/, (route) => route.abort())
  await page.goto('/privacy')
  await menu(page).getByRole('button', { name: '로그아웃' }).click()
  await expect(page.getByText('로그아웃하지 못했습니다. 다시 눌러 주세요.')).toBeVisible()
  await page.getByRole('button', { name: '탈퇴', exact: true }).click()
  await page.getByRole('button', { name: '모두 지우고 탈퇴' }).click()
  await expect(page.getByText('탈퇴하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')).toBeVisible()
})
