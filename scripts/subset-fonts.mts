/**
 * 화면에 늘 나오는 글자만 담은 글꼴을 구글 글꼴에서 받아 src/app/fonts에 둔다. 가게 이름처럼 여기에 없는 글자는 원래 글꼴의 조각이 채운다.
 * 화면의 글을 많이 고치거나 동네를 더하면 다시 돌린다. 안 돌려도 보이는 것은 같고 받는 양만 늘어난다. 실행: npx tsx scripts/subset-fonts.mts
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { AREAS } from '../src/lib/areas'

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
const unique = (text: string) => [...new Set(ASCII + text)].filter((letter) => letter >= ' ').sort().join('')
const files = globSync(['src/app/**/*.tsx', 'src/app/**/*.ts', 'src/lib/*.ts'])
  .filter((file) => !/[\\/](api|terms|privacy)[\\/]|\.test\.|sample-places|place-filter|[\\/]hours\.ts/.test(file))
const code = files.map((file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '')).join('')
// 날짜와 요일은 브라우저가 쓴다.
const words = unique(code + '년월일화수목금토')
// 표지판 글꼴은 동네 이름, 로고, 지도의 번호, 화면 제목에 쓴다.
const signs = unique('하루코스·' + AREAS.map(({ name }) => name).join('') + [...code.matchAll(/className="sign">([^<{]+)/g)].map(([, title]) => title).join(''))
// 구글은 브라우저를 보고 글꼴을 고른다. next/font와 같은 것을 받아야 조각과 모양이 같다.
const headers = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36' }

for (const [name, family, letters] of [['text-400', 'IBM+Plex+Sans+KR:wght@400', words], ['text-600', 'IBM+Plex+Sans+KR:wght@600', words], ['sign', 'Do+Hyeon', signs]]) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}&text=${encodeURIComponent(letters)}`, { headers })).text()
  const font = Buffer.from(await (await fetch(css.match(/url\(([^)]+)\)/)![1], { headers })).arrayBuffer())
  if (font.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${name}: 글꼴이 아닌 것을 받았습니다`)
  writeFileSync(`src/app/fonts/${name}.woff2`, font)
  console.log(name, `${[...letters].length}자 ${Math.round(font.length / 1024)}KB`)
}
