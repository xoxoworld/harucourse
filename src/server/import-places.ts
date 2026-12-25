import { AREAS } from '../lib/areas'
import { dedupe, isCoursePlace } from '../lib/place-filter'
import { straightKm } from '../lib/travel'
import { db } from './db'
import { PLACE_TYPE_IDS, type ListedPlace, type TourApi } from './tour-api'

const CONCURRENCY = 4
const SHOPPING = 38
/** 쇼핑은 전체의 절반이 넘어 하루 한도를 다 쓴다. 동네마다 가까운 곳만 영업시간을 받는다. */
const SHOPS_PER_AREA = 40

/** 4개씩 동시에 처리한다. 하나가 실패하면 진행 중이던 것만 마치고 멈춘다. */
async function forEachConcurrently<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items]
  let failed = false
  const results = await Promise.allSettled(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let item = queue.shift(); item !== undefined && !failed; item = queue.shift()) {
        try {
          await work(item)
        } catch (error) {
          failed = true
          throw error
        }
      }
    }),
  )
  const failure = results.find((result) => result.status === 'rejected')
  if (failure) throw failure.reason
}

async function listAll(api: TourApi): Promise<ListedPlace[]> {
  const found = new Map<string, ListedPlace>()
  const requests = AREAS.flatMap((area) => PLACE_TYPE_IDS.map((typeId) => ({ area, typeId })))
  await forEachConcurrently(requests, async ({ area, typeId }) => {
    for (const place of await api.list(area, typeId)) found.set(place.contentId, place)
  })
  // 순서를 고정해야 중복 가운데 늘 같은 곳이 남는다.
  const sorted = [...found.values()].sort((a, b) => Number(a.contentId) - Number(b.contentId))
  // 서울 가장자리의 반경에는 광명, 고양, 하남의 가게도 들어온다.
  return dedupe(sorted.filter((place) => place.address.startsWith('서울') && isCoursePlace(place.typeId, place.title)))
}

function worthDetail(listed: ListedPlace[]) {
  const shops = listed.filter(({ typeId }) => typeId === SHOPPING)
  const near = AREAS.flatMap((area) => shops
    .map((shop) => ({ shop, km: straightKm(area, shop) }))
    .filter(({ km }) => km <= area.radiusKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, SHOPS_PER_AREA)
    .map(({ shop }) => shop))
  return [...listed.filter(({ typeId }) => typeId !== SHOPPING), ...near].map(({ contentId }) => contentId)
}

/** 목록을 모두 받은 뒤 저장하고, 새로 생기거나 바뀐 곳만 상세를 받는다. 멈춰도 다시 실행하면 이어진다. */
export async function importPlaces(api: TourApi, { maxDetails }: { maxDetails: number }) {
  const listed = await listAll(api)
  if (!listed.length) throw new Error('TourAPI 목록에 한 곳도 없습니다')

  const lastSeenAt = new Date()
  await db.$transaction([
    ...listed.map((place) => {
      const data = { ...place, lastSeenAt, gone: false }
      return db.place.upsert({ where: { contentId: place.contentId }, create: data, update: data })
    }),
    db.place.updateMany({ where: { contentId: { notIn: listed.map((place) => place.contentId) } }, data: { gone: true } }),
  ])

  const needsDetail = {
    gone: false,
    OR: [{ detailModifiedTime: null, contentId: { in: worthDetail(listed) } }, { detailModifiedTime: { not: { equals: db.place.fields.modifiedTime } } }],
  }
  // 며칠에 나눠 받을 때 맛집과 전시가 먼저 채워지게 쇼핑을 뒤로 보낸다.
  const waiting = (await db.place.findMany({ where: needsDetail, orderBy: { contentId: 'asc' } }))
    .sort((a, b) => Number(a.typeId === SHOPPING) - Number(b.typeId === SHOPPING))
    .slice(0, maxDetails)
  await forEachConcurrently(waiting, async ({ contentId, typeId, modifiedTime }) => {
    const detail = await api.detail(contentId, typeId)
    await db.place.update({ where: { contentId }, data: { ...detail, detailModifiedTime: modifiedTime } })
  })
  return { listed: listed.length, details: waiting.length, remaining: await db.place.count({ where: needsDetail }) }
}
