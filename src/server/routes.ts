import { z } from 'zod'
import { straightKm, travelBetween, type Point, type Route } from '../lib/travel'
import { takeUsage } from './usage'

/** 도보와 대중교통이 각각 하루 1,000건 무료다. 로컬에서 쓸 몫을 남긴다. */
const DAILY_LIMIT = 900
const TIMEOUT_MS = 5000
/** 대중교통 앞뒤로 걷는 길은 선으로 오지 않는다. 이보다 먼 곳에서 시작하면 잘못 온 답이다. */
const MAX_OFF_KM = 3

const steps = z.array(z.object({ path: z.object({ points: z.array(z.tuple([z.number(), z.number()]).rest(z.number())) }).nullish() }))
const walk = z.object({ route: z.object({ properties: z.object({ totalTime: z.number().positive() }), legs: z.array(z.object({ steps })) }) })
const transit = z.object({ routes: z.array(z.object({ properties: z.object({ totalTime: z.number().positive(), transfers: z.number().int().min(0) }), steps })).min(1) })

/** 카카오의 답을 화면에 필요한 만큼만 남긴다. 길을 찾지 못했으면 null. */
export function readRoute(mode: 'walk' | 'transit', answer: unknown): Route | null {
  const pathOf = (all: z.infer<typeof steps>) => all.flatMap(({ path }) => path?.points.map(([lng, lat]) => ({ lat, lng })) ?? [])
  if (mode === 'walk') {
    const read = walk.safeParse(answer)
    if (!read.success) return null
    const { properties, legs } = read.data.route
    return { minutes: Math.ceil(properties.totalTime / 60), transfers: 0, path: pathOf(legs.flatMap(({ steps }) => steps)) }
  }
  const read = transit.safeParse(answer)
  if (!read.success) return null
  const { properties, steps: all } = read.data.routes[0]
  return { minutes: Math.ceil(properties.totalTime / 60), transfers: properties.transfers, path: pathOf(all) }
}

/** 받은 길은 저장하지 않고 AI에도 넘기지 않는다(카카오 운영정책 제5조). 받지 못하면 null이고, 화면은 어림값을 쓴다. */
export async function findRoute(from: Point, to: Point, now: Date): Promise<Route | null> {
  const key = process.env.KAKAO_REST_API_KEY
  if (!key) return null
  const { mode } = travelBetween(from, to)
  try {
    if (!(await takeUsage(`route:${mode}`, DAILY_LIMIT, now, { timeZone: 'Asia/Seoul' }))) return null
    const query = new URLSearchParams({ start_x: `${from.lng}`, start_y: `${from.lat}`, end_x: `${to.lng}`, end_y: `${to.lat}` })
    const response = await fetch(`https://dapi.kakao.com/v2/routing/${mode === 'walk' ? 'walk' : 'publictraffic'}?${query}`, {
      headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`카카오 경로 응답 ${response.status}`)
    const route = readRoute(mode, await response.json())
    return route && route.path.every((point) => straightKm(from, point) < straightKm(from, to) + MAX_OFF_KM) ? route : null
  } catch (error) {
    console.error('경로 찾기 실패:', error)
    return null
  }
}
