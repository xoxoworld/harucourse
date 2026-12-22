// 0단계 확인용: 동네별로 TourAPI에 장소와 영업시간이 얼마나 있는지 센다.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const API = 'https://apis.data.go.kr/B551011/KorService2/'
const OUTPUT = fileURLToPath(new URL('../docs/stage0-place-data.md', import.meta.url))
const SAMPLE = 30
const TYPES = [
  { id: 39, name: '음식점', hours: 'opentimefood' },
  { id: 38, name: '쇼핑', hours: 'opentime' },
  { id: 14, name: '문화시설', hours: 'usetimeculture' },
  { id: 12, name: '관광지', hours: 'usetime' },
]
const AREAS = [
  { name: '성수', mapY: 37.5446, mapX: 127.0557 },
  { name: '홍대', mapY: 37.5568, mapX: 126.9237 },
  { name: '종로', mapY: 37.5716, mapX: 126.9919 },
]

const plain = (html) =>
  String(html ?? '').replace(/<[^>]*>|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

export function parseItems(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`JSON이 아닌 응답: ${plain(text).slice(0, 200) || '빈 응답'}`)
  }
  const { header, body } = data?.response ?? {}
  if (header?.resultCode !== '0000' || !body) {
    throw new Error(`API 오류: ${JSON.stringify(header ?? data).slice(0, 200)}`)
  }
  return { total: Number(body.totalCount), items: [body.items?.item ?? []].flat() }
}

function hoursText(typeId, intro) {
  return plain(intro[TYPES.find((type) => type.id === typeId).hours])
}

export function hasHours(typeId, intro) {
  return hoursText(typeId, intro) !== ''
}

export function judge({ food, others, checked, withHours }) {
  return food >= 10 && others >= 10 && checked > 0 && withHours / checked >= 0.5
}

async function call(operation, params) {
  const query = new URLSearchParams({
    serviceKey: process.env.TOUR_API_KEY,
    MobileOS: 'ETC',
    MobileApp: 'harucourse',
    _type: 'json',
    ...params,
  })
  const response = await fetch(`${API}${operation}?${query}`, { signal: AbortSignal.timeout(10_000) })
  const text = await response.text()
  if (!response.ok) throw new Error(`${operation}: HTTP ${response.status} ${plain(text).slice(0, 200)}`)
  return parseItems(text)
}

async function checkArea({ name, mapX, mapY }) {
  const groups = []
  for (const type of TYPES) {
    const { total, items } = await call('locationBasedList2', {
      mapX, mapY, radius: 1000, numOfRows: 100, contentTypeId: type.id,
    })
    const places = []
    for (const item of items.slice(0, SAMPLE)) {
      const intro = await call('detailIntro2', { contentId: item.contentid, contentTypeId: type.id })
      places.push({ title: plain(item.title), hours: hoursText(type.id, intro.items[0] ?? {}) })
    }
    groups.push({ type, total, places })
    console.log(`${name} ${type.name}: ${total}곳`)
  }
  const food = groups.find((group) => group.type.id === 39).total
  const sampled = groups.flatMap((group) => group.places)
  const counts = {
    food,
    others: groups.reduce((sum, group) => sum + group.total, 0) - food,
    checked: sampled.length,
    withHours: sampled.filter((place) => place.hours).length,
  }
  return { name, groups, passed: judge(counts) }
}

function report(areas) {
  const passed = areas.filter((area) => area.passed).length
  const lines = [
    '# 0단계: 장소 데이터 확인 결과', '',
    `실행: ${new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })} · 출처: 한국관광공사 TourAPI · 역 반경 1km · 영업시간은 분류마다 앞의 ${SAMPLE}곳까지 확인`, '',
    `**통과한 동네: ${passed}/${areas.length} → ${passed >= 2 ? 'A (TourAPI만)' : 'B (직접 등록 추가)'}**`, '',
    '| 동네 | 분류 | 장소 수 | 영업시간 있음 / 확인 | 동네 통과 |', '|---|---|---|---|---|',
  ]
  for (const area of areas) {
    for (const { type, total, places } of area.groups) {
      const withHours = places.filter((place) => place.hours).length
      lines.push(`| ${area.name} | ${type.name} | ${total} | ${withHours} / ${places.length} | ${area.passed ? '통과' : '미달'} |`)
    }
  }
  for (const area of areas) {
    for (const { type, places } of area.groups) {
      lines.push('', `## ${area.name} · ${type.name}`, '')
      lines.push(...(places.length ? places.map((place) => `- ${place.title}: ${place.hours || '영업시간 없음'}`) : ['없음']))
    }
  }
  return lines.join('\n') + '\n'
}

async function main() {
  const key = process.env.TOUR_API_KEY
  if (!key) {
    console.error('.env.local에 TOUR_API_KEY를 넣어 주세요')
    process.exitCode = 1
    return
  }
  try {
    const areas = []
    for (const area of AREAS) areas.push(await checkArea(area))
    await writeFile(OUTPUT, report(areas))
    console.log('docs/stage0-place-data.md에 저장했습니다')
  } catch (error) {
    // 오류 응답이 키를 되돌려 보낼 수 있어 가린다.
    const message = [key, encodeURIComponent(key)].reduce((text, secret) => text.replaceAll(secret, '[키]'), error.message)
    console.error(`멈췄습니다. ${message}`)
    process.exitCode = 1
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
