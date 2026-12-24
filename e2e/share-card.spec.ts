import { expect, test } from '@playwright/test'

test('링크를 공유하면 제목, 설명, 이미지가 나온다', async ({ page, request }) => {
  await page.goto('/')
  const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`)
  await expect(meta('og:title')).toHaveAttribute('content', '하루코스')
  await expect(meta('og:description')).toHaveAttribute('content', /서울 하루 코스/)
  await expect(meta('twitter:card')).toHaveAttribute('content', 'summary_large_image')
  const image = await request.get((await meta('og:image').getAttribute('content'))!)
  expect(image.headers()['content-type']).toBe('image/png')
  const png = await image.body()
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
})
