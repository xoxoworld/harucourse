import { AREAS } from '../lib/areas'
import { TASTE_NAMES, TIME_STEP, type CourseRequest } from '../lib/course-request'
import { mustProblem } from '../lib/must'
import { SAMPLE_PLACE_IDS } from '../lib/sample-places'
import type { KeptPlace } from '../lib/edit-request'
import { straightKm } from '../lib/travel'
import { findCandidates, findPlaces, type Candidate } from './candidates'
import { BusyError, createGemini, SlowError, type AskAi } from './gemini'
import { arrange, MIN_STOPS, planCourse, PlanError, type PlannedCourse } from './plan-course'
import { clientIp, personKey, takeUsage } from './usage'

export type CourseResult = PlannedCourse & { source: 'ai' | 'sample'; notice: string | null }
/** backup은 ask가 바쁘거나 늦을 때 묻는 모델 */
type Options = { ask: AskAi | null; backup?: AskAi; ip: string; now: Date; salt: string; dailyLimit: number; retryMs?: number; userId?: string | null }

const PER_PERSON = 5
const SAMPLE_STAY = 60

/** 잰 기록에서 첫 모델이 답한 22번 중 14번이 7초 안에 왔다. 늦으면 다음 모델(보통 2초)에 묻는다. */
export const FIRST_TIMEOUT_MS = 7_000
const TOO_FEW = '조건에 맞는 곳이 적어'

class DailyLimitError extends Error {}

export function aiOptions(request: Request, now: Date): Options {
  const { GEMINI_API_KEY, USAGE_SALT, DAILY_AI_LIMIT } = process.env
  return {
    // 비교 결과는 docs/stage1b-result.md에 있다.
    ask: GEMINI_API_KEY && USAGE_SALT ? createGemini(GEMINI_API_KEY, 'gemini-helium', FIRST_TIMEOUT_MS) : null,
    backup: GEMINI_API_KEY ? createGemini(GEMINI_API_KEY, 'gemini-3.5-flash-lite') : undefined,
    ip: clientIp(request),
    now,
    salt: USAGE_SALT ?? '',
    dailyLimit: Number(DAILY_AI_LIMIT || 400),
  }
}

export async function sampleCourse(request: CourseRequest, reason: string): Promise<CourseResult> {
  const places = (await findPlaces(SAMPLE_PLACE_IDS[request.areaId])).filter(({ taste }) => request.tastes.includes(taste))
  const suggestions = places.map((_, i) => ({ number: i + 1, stayMinutes: SAMPLE_STAY, reason: '' }))
  // 이른 시각에는 아직 연 곳이 없을 수 있어 시작을 늦춰 본다.
  for (let start = request.start; start < request.end; start += TIME_STEP) {
    const { stops } = arrange({ ...request, start }, places, suggestions)
    // 예시에서 빠진 곳은 사용자가 고른 곳이 아니므로 알리지 않는다.
    if (stops.length >= MIN_STOPS) return { source: 'sample', notice: `${reason} 예시 코스를 보여 드립니다.`, stops, dropped: [] }
  }
  // 팝업은 예시에 없다. 시간을 바꿔도 나오지 않으므로 진짜 까닭을 말한다.
  if (request.tastes.every((taste) => taste === 'popup')) {
    return { source: 'sample', notice: `${reason} 코스를 만들지 못했습니다. 다른 취향도 함께 골라 주세요.`, stops: [], dropped: [] }
  }
  return { source: 'sample', notice: '그 시간에 여는 곳을 찾지 못했습니다. 시간이나 취향을 바꿔 주세요.', stops: [], dropped: [] }
}

type Pool = { candidates: Candidate[]; breaks: Candidate[] }

/** 고른 취향의 후보와, 같은 취향이 이어질 때 끼울 명소를 한 번에 찾는다. */
async function findPool(request: CourseRequest, userId: Options['userId'], skip: string[] = []): Promise<Pool> {
  const found = await findCandidates({ ...request, tastes: [...new Set([...request.tastes, 'culture' as const])] }, { userId })
  const chosen = ({ taste }: Candidate) => request.tastes.includes(taste)
  const usable = found.filter(({ id }) => !skip.includes(id))
  return { candidates: usable.filter(chosen), breaks: usable.filter((place) => !chosen(place)) }
}

/** 한도 안에서 AI로 짠다. 안 되면 화면에 보여 줄 이유를 돌려준다. readPool은 후보나 이유를 준다. */
async function planWithAi(
  request: CourseRequest,
  { ask, backup, ip, now, salt, dailyLimit, retryMs = 2_000 }: Options,
  readPool: () => Promise<Pool | string>,
  keep?: Parameters<typeof planCourse>[3],
): Promise<{ course: PlannedCourse } | { reason: string; answered?: boolean }> {
  const unavailable = '지금은 AI로 만들 수 없어'
  if (!ask) return { reason: unavailable }

  if (!(await takeUsage(personKey(ip, salt), PER_PERSON, now))) return { reason: '오늘 만들 수 있는 횟수를 모두 썼습니다.' }

  // 장소를 모두 읽으므로 한도를 확인한 뒤에 부른다.
  const pool = await readPool()
  if (typeof pool === 'string') return { reason: pool }
  const { candidates, breaks } = pool
  if (candidates.length < MIN_STOPS) return { reason: TOO_FEW }

  const counted = (model: AskAi): AskAi => async (prompt) => {
    if (!(await takeUsage('ai', dailyLimit, now))) throw new DailyLimitError('하루 AI 한도를 모두 썼습니다')
    return model(prompt)
  }
  let firstIsSlow = false
  const countedAsk: AskAi = async (prompt) => {
    // 바쁘다는 답은 금방 오고 금방 풀린다. 다른 모델에 묻고, 그것도 바쁘면 잠시 뒤 한 번만 더 묻는다.
    for (const model of backup ? (firstIsSlow ? [backup] : [ask, backup]) : [ask]) {
      try {
        return await counted(model)(prompt)
      } catch (error) {
        // 다시 물을 때 또 기다리면 함수 제한 시간을 넘길 수 있다.
        if (error instanceof SlowError && model === ask) firstIsSlow = true
        // 다음 모델까지 늦으면 이미 오래 기다렸으므로 그만둔다.
        const passOn = error instanceof BusyError || (error instanceof SlowError && backup && model !== backup)
        if (!passOn) throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, retryMs))
    // 첫 모델은 하루 한도가 작아 이미 다 썼을 수 있다.
    return counted(backup ?? ask)(prompt)
  }
  try {
    return { course: await planCourse(request, candidates, countedAsk, keep, breaks) }
  } catch (error) {
    if (error instanceof DailyLimitError) return { reason: '오늘 준비된 AI 사용량이 모두 찼습니다.' }
    console.error('코스 만들기 실패:', error instanceof Error ? error.message : error)
    return { reason: unavailable, answered: error instanceof PlanError }
  }
}

/** must는 후보 맨 앞에 두고 반드시 넣는다. */
async function planNew(request: CourseRequest, options: Options, must: Candidate[] = []): Promise<{ course: CourseResult } | { reason: string; answered?: boolean }> {
  let hadPopup = false
  const mustIds = must.map(({ id }) => id)
  const result = await planWithAi(request, options, async () => {
    const { candidates, breaks } = await findPool(request, options.userId, mustIds)
    hadPopup = candidates.some(({ taste }) => taste === 'popup')
    return { candidates: [...must, ...candidates], breaks }
  }, mustIds.map((placeId) => ({ placeId })))
  if (!('course' in result)) return result
  const missed = request.tastes.filter((taste) => !result.course.stops.some((stop) => stop.taste === taste))
  const others = missed.filter((taste) => taste !== 'popup').map((taste) => TASTE_NAMES[taste])
  const why = hadPopup
    ? '이번에는 내 팝업을 넣지 못했습니다. 조건을 바꾸거나 다시 짜 보세요.'
    : '그날 이 동네에서 갈 수 있는 내 팝업이 없어 다른 곳으로 짰습니다.'
  const notice = [
    missed.includes('popup') && why,
    others.length > 0 && `이번 코스에 넣지 못한 취향이 있습니다: ${others.join(', ')}. 시간을 늘리거나 다시 짜 보세요.`,
  ].filter(Boolean).join(' ') || null
  return { course: { source: 'ai', notice, ...result.course } }
}

export async function makeCourse(request: CourseRequest, options: Options): Promise<CourseResult> {
  const result = await planNew(request, options)
  return 'course' in result ? result.course : sampleCourse(request, result.reason)
}

/** 꼭 갈 곳이 모두 들어간 코스만 준다. 안 되면 예시로 바꾸지 않고 이유를 준다. */
export async function makeCourseWith(mustIds: string[], request: CourseRequest, options: Options): Promise<{ ok: true; course: CourseResult } | { ok: false; message: string }> {
  const area = AREAS.find(({ id }) => id === request.areaId)!
  const must = await findPlaces(mustIds)
  const lost = mustIds.findIndex((id) => !must.some((place) => place.id === id))
  // 한도를 세기 전에 거른다. 세 곳만 번호로 읽어 가볍다.
  const problem = lost >= 0 ? `꼭 갈 곳 ${lost + 1}번의 정보가 없어졌습니다. 빼고 다시 눌러 주세요.`
    : must.some((place) => straightKm(area, place) > area.radiusKm) ? '꼭 갈 곳이 고른 동네 밖에 있습니다. 빼고 다시 눌러 주세요.'
    : mustProblem(request, must)
  if (problem) return { ok: false, message: problem }

  const result = await planNew(request, options, must)
  if ('course' in result) return { ok: true, course: result.course }
  return {
    ok: false,
    message: result.answered ? '꼭 갈 곳을 모두 넣은 코스를 만들지 못했습니다. 시간을 늘리거나 한 곳을 빼 주세요.'
      : result.reason === TOO_FEW ? '꼭 갈 곳과 이을 만한 곳이 적습니다. 취향이나 시간을 바꿔 주세요.'
      : `${result.reason} 꼭 갈 곳을 넣지 못했습니다. 꼭 갈 곳을 빼면 예시 코스를 볼 수 있습니다.`,
  }
}

/** 고정한 곳은 두고 나머지를 새로 고른다. 안 되면 예시로 바꾸지 않고 이유만 준다. */
export async function remakeCourse(
  { request, keep, avoid }: { request: CourseRequest; keep: KeptPlace[]; avoid: string[] },
  options: Options,
): Promise<{ ok: true; course: PlannedCourse } | { ok: false; message: string }> {
  const keptIds = keep.map(({ placeId }) => placeId)
  const { userId } = options
  const readPool = async () => {
    const kept = await findPlaces(keptIds, userId ? { userId, date: request.date } : undefined)
    if (kept.length < keep.length) return '고정한 곳의 정보가 없어져'
    const { candidates, breaks } = await findPool(request, userId, [...keptIds, ...avoid])
    return candidates.length ? { candidates: [...kept, ...candidates], breaks } : TOO_FEW
  }
  const result = await planWithAi(request, options, readPool, keep)
  return 'course' in result ? { ok: true, course: result.course } : { ok: false, message: `${result.reason} 지금 코스를 그대로 둡니다.` }
}
