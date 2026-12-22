import { z } from 'zod'
import type { Area } from '../lib/areas'

const BASE_URL = 'https://apis.data.go.kr/B551011/KorService2/'
const PAGE_SIZE = 100
const RADIUS_M = 1000
const MAX_ATTEMPTS = 4
/** TourAPI 오류 23: 초당 요청 수 초과. 하루 한도(22)는 기다려도 풀리지 않아 다시 시도하지 않는다. */
const PER_SECOND_LIMIT = /"returnReasonCode"\s*:\s*"23"|<returnReasonCode>23</

/** 가져오는 분류와, 분류마다 다른 영업시간 · 휴무일 필드 이름 */
const DETAIL_FIELDS: Record<number, { hours: string; rest: string }> = {
  39: { hours: 'opentimefood', rest: 'restdatefood' },
  38: { hours: 'opentime', rest: 'restdateshopping' },
  14: { hours: 'usetimeculture', rest: 'restdateculture' },
  12: { hours: 'usetime', rest: 'restdate' },
}
export const PLACE_TYPE_IDS = Object.keys(DETAIL_FIELDS).map(Number)

const envelopeSchema = z.object({
  response: z.object({
    header: z.object({ resultCode: z.string() }),
    body: z.object({
      totalCount: z.coerce.number().int(),
      // 0건이면 빈 문자열, 1건이면 배열이 아닌 객체로 온다.
      items: z.union([z.literal('').transform(() => []), z.object({ item: z.unknown() }).transform(({ item }) => [item].flat())]),
    }),
  }),
})

const listedSchema = z.object({
  contentid: z.string().min(1),
  contenttypeid: z.coerce.number(),
  title: z.string().min(1),
  addr1: z.string(),
  mapx: z.coerce.number().min(124).max(132),
  mapy: z.coerce.number().min(33).max(39),
  lclsSystm3: z.string(),
  modifiedtime: z.string().min(1),
  firstimage: z.string(),
  cpyrhtDivCd: z.string(),
})

export type ListedPlace = {
  contentId: string
  typeId: number
  title: string
  address: string
  lat: number
  lng: number
  categoryCode: string
  modifiedTime: string
  imageUrl: string | null
  imageLicense: string | null
}
export type TourApi = {
  list(area: Area, typeId: number): Promise<ListedPlace[]>
  detail(contentId: string, typeId: number): Promise<{ hoursText: string; restText: string }>
}

function plain(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim()
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function createTourApi(
  key: string,
  fetcher: typeof fetch = fetch,
  { intervalMs = 200, retryMs = 1500 } = {},
): TourApi {
  let nextSlot = 0
  /** 동시에 불러도 요청 시작은 intervalMs씩 떨어뜨린다. */
  async function waitForSlot() {
    const now = Date.now()
    const slot = Math.max(now, nextSlot)
    nextSlot = slot + intervalMs
    if (slot > now) await sleep(slot - now)
  }

  /** 오류 응답이 키를 되돌려 보낼 수 있다. 자르기 전에 가려야 일부도 남지 않는다. */
  const fail = (operation: string, detail: string) => {
    const masked = detail.replaceAll(key, '[키]').replaceAll(encodeURIComponent(key), '[키]')
    return new Error(`${operation}: ${masked.slice(0, 300)}`)
  }

  async function call(operation: string, params: Record<string, string>, attempt = 1): Promise<z.infer<typeof envelopeSchema>['response']['body']> {
    await waitForSlot()
    const query = new URLSearchParams({ serviceKey: key, MobileOS: 'ETC', MobileApp: 'harucourse', _type: 'json', ...params })
    let response: Response
    let text: string
    try {
      response = await fetcher(`${BASE_URL}${operation}?${query}`, { signal: AbortSignal.timeout(15_000) })
      text = await response.text()
    } catch (error) {
      throw fail(operation, `연결 실패 ${String(error)}`)
    }
    if (attempt < MAX_ATTEMPTS && PER_SECOND_LIMIT.test(text)) {
      await sleep(retryMs * attempt)
      return call(operation, params, attempt + 1)
    }
    if (!response.ok) throw fail(operation, `HTTP ${response.status} ${text}`)
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      throw fail(operation, `JSON이 아닌 응답 ${text}`)
    }
    const envelope = envelopeSchema.safeParse(json)
    if (!envelope.success || envelope.data.response.header.resultCode !== '0000') throw fail(operation, `API 오류 ${text}`)
    return envelope.data.response.body
  }

  return {
    async list(area, typeId) {
      const items: unknown[] = []
      let total = 0
      for (let page = 1; page === 1 || (page - 1) * PAGE_SIZE < total; page += 1) {
        const body = await call('locationBasedList2', {
          mapX: String(area.lng), mapY: String(area.lat), radius: String(RADIUS_M),
          contentTypeId: String(typeId), numOfRows: String(PAGE_SIZE), pageNo: String(page),
        })
        total = body.totalCount
        items.push(...body.items)
      }
      const places = z.array(listedSchema).parse(items)
      const unique = new Set(places.map((place) => place.contentid)).size
      if (unique !== total) throw new Error(`locationBasedList2: 개수가 맞지 않음 (${unique} / ${total})`)

      return places.map((item) => {
        const licensed = item.firstimage !== '' && /^Type[13]$/.test(item.cpyrhtDivCd)
        return {
          contentId: item.contentid,
          typeId: item.contenttypeid,
          title: plain(item.title),
          address: item.addr1,
          lat: item.mapy,
          lng: item.mapx,
          categoryCode: item.lclsSystm3,
          modifiedTime: item.modifiedtime,
          imageUrl: licensed ? item.firstimage.replace(/^http:/, 'https:') : null,
          imageLicense: licensed ? item.cpyrhtDivCd : null,
        }
      })
    },

    async detail(contentId, typeId) {
      const fields = DETAIL_FIELDS[typeId]
      const { items } = await call('detailIntro2', { contentId, contentTypeId: String(typeId) })
      if (!items.length) return { hoursText: '', restText: '' }
      const intro = z.object({ [fields.hours]: z.string(), [fields.rest]: z.string() }).parse(items[0])
      return { hoursText: plain(intro[fields.hours]), restText: plain(intro[fields.rest]) }
    },
  }
}
