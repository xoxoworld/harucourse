import { expect, type Page } from '@playwright/test'
import type { CourseResult } from '../src/server/make-course'
import type { PlannedStop } from '../src/server/plan-course'
import { fakeMap } from './fake-map'

export const stop = (placeId: string, title: string, start: number, extra: Partial<PlannedStop> = {}): PlannedStop => ({
  placeId, title, start, end: start + 60, address: '서울 성동구', taste: 'cafe', lat: 37.5446, lng: 127.0557,
  hoursText: '10:00~22:00', restText: '연중무휴', hours: 'open', restKnown: true, travel: { mode: 'walk', minutes: 0 }, reason: '', ...extra,
})
export const course: CourseResult = {
  source: 'ai', notice: null, dropped: [],
  stops: [
    stop('1', '제주국수', 720, { travel: null, taste: 'food' }),
    stop('2', '성수연방', 780),
    stop('3', '이름이아주아주아주길어서한줄에들어가지않는카페본점성수낙낙플래그십스토어', 840),
  ],
}

export async function open(page: Page, made: CourseResult = course) {
  await fakeMap(page)
  await page.route('**/api/courses', (route) => route.fulfill({ json: made }))
  await page.goto('/')
  await page.getByRole('button', { name: '코스 만들기' }).click()
  const items = page.getByRole('list', { name: '일정' }).getByRole('listitem')
  await expect(items).toHaveCount(made.stops.length)
  // 고치기 버튼은 접혀 있다. 접힌 모습은 course.spec.ts에서 따로 본다.
  await items.locator('details').evaluateAll((all: HTMLDetailsElement[]) => all.forEach((el) => { el.open = true }))
  return items
}
export const said = (page: Page) => page.locator('.said [role=status]')

/** 크롬 번역은 글을 떼어 내고 <font>로 감싼 번역을 끼운다. React는 떼어 낸 글을 그대로 쥐고 있다. */
export const translate = (page: Page) => page.evaluate(() => {
  const swap = (text: Text) => {
    if (!text.data.trim() || text.parentElement!.closest('font, select, script, style')) return
    const font = document.createElement('font')
    font.textContent = text.data
    text.replaceWith(font)
  }
  const all = (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const texts: Text[] = []
    while (walker.nextNode()) texts.push(walker.currentNode as Text)
    texts.forEach(swap)
  }
  all(document.body)
  new MutationObserver((changes) => changes.flatMap(({ addedNodes }) => [...addedNodes]).filter((node) => node.isConnected).forEach((node) => (node instanceof Text ? swap(node) : all(node)))).observe(document.body, { childList: true, subtree: true })
})

export const openMore = (page: Page) => page.getByText('더 자세히').click()
export const otherDay = (page: Page) => page.getByRole('radio', { name: '다른 날' }).check()
export const openLogin = (page: Page) => page.getByRole('navigation', { name: '계정' }).getByRole('button', { name: '로그인', exact: true }).click()
