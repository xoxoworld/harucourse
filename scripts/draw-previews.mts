/**
 * 공유한 코스의 미리보기 그림을 동네마다 그려 public/og에 둔다. 동네를 더하거나 이름을 바꾸면 다시 돌린다.
 * 앱의 글꼴을 쓰므로 먼저 앱을 켠다. 실행: npx tsx scripts/draw-previews.mts [앱 주소]
 */
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { AREAS } from '../src/lib/areas'

const css = `
  body { margin: 0; width: 1200px; height: 630px; background: #fff; color: #17233f; }
  h1 { margin: 0; position: absolute; left: 90px; top: 78px; font: 400 136px/1.1 var(--font-sign); }
  p { margin: 0; position: absolute; left: 90px; top: 258px; font: 400 40px/1.4 var(--font-text); }
  ol { position: absolute; inset: 380px 0 0; margin: 0; padding: 55px 30px 0; box-sizing: border-box; display: flex; list-style: none; background: #e6eaf1; }
  ol::before { content: ''; position: absolute; left: 0; right: 0; top: 82px; height: 18px; background: #c4005a; }
  li { position: relative; flex: 1; text-align: center; font: 400 42px/1.2 var(--font-sign); color: #55607a; white-space: nowrap; }
  li:nth-last-child(n + 8), li:nth-last-child(n + 8) ~ li { font-size: 32px; }
  li::before { content: ''; display: block; box-sizing: border-box; width: 72px; height: 72px; margin: 0 auto 26px; border: 14px solid #c4005a; border-radius: 50%; background: #fff; }
  .here { color: #17233f; }
  .here::before { box-shadow: inset 0 0 0 7px #fff; background: #17233f; }`

mkdirSync('public/og', { recursive: true })
const browser = await chromium.launch()
// 앱의 스크립트가 늦게 돌면 그려 넣은 것을 원래 글로 되돌린다.
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, javaScriptEnabled: false })
for (const { id, name, region } of AREAS) {
  await page.goto(`${process.argv[2] ?? 'http://localhost:3000'}/terms`)
  const line = AREAS.filter((area) => area.region === region).sort((a, b) => a.lng - b.lng)
    .map((area) => `<li${area.id === id ? ' class="here"' : ''}>${area.name}</li>`).join('')
  await page.evaluate(async (html) => {
    document.body.innerHTML = html
    await document.fonts.ready
  }, `<style>${css}</style><h1${name.length > 5 ? ' style="font-size: 124px"' : ''}>${name} 하루코스</h1><p>갈 순서와 길을 지도에서 보세요</p><ol>${line}</ol>`)
  await page.screenshot({ path: `public/og/${id}.png` })
}
await browser.close()
