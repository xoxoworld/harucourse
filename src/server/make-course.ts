import { createHmac } from 'node:crypto'
import { TIME_STEP, type CourseRequest } from '../lib/course-request'
import { SAMPLE_PLACE_IDS } from '../lib/sample-places'
import { findCandidates, findPlaces } from './candidates'
import { BusyError, type AskAi } from './gemini'
import { arrange, MIN_STOPS, planCourse, type PlannedCourse } from './plan-course'
import { takeUsage } from './usage'

export type CourseResult = PlannedCourse & { source: 'ai' | 'sample'; notice: string | null }
/** backup은 ask가 바쁠 때 묻는 모델 */
type Options = { ask: AskAi | null; backup?: AskAi; ip: string; now: Date; salt: string; dailyLimit: number; retryMs?: number }

const PER_PERSON = 5
const SAMPLE_STAY = 60

class DailyLimitError extends Error {}

async function sampleCourse(request: CourseRequest, reason: string): Promise<CourseResult> {
  const places = (await findPlaces(SAMPLE_PLACE_IDS[request.areaId])).filter(({ taste }) => request.tastes.includes(taste))
  const suggestions = places.map((_, i) => ({ number: i + 1, stayMinutes: SAMPLE_STAY, reason: '' }))
  // 이른 시각에는 아직 연 곳이 없을 수 있어 시작을 늦춰 본다.
  for (let start = request.start; start < request.end; start += TIME_STEP) {
    const { stops } = arrange({ ...request, start }, places, suggestions)
    // 예시에서 빠진 곳은 사용자가 고른 곳이 아니므로 알리지 않는다.
    if (stops.length >= MIN_STOPS) return { source: 'sample', notice: `${reason} 예시 코스를 보여 드립니다.`, stops, dropped: [] }
  }
  return { source: 'sample', notice: '그 시간에 여는 곳을 찾지 못했습니다. 시간이나 취향을 바꿔 주세요.', stops: [], dropped: [] }
}

export async function makeCourse(request: CourseRequest, { ask, backup, ip, now, salt, dailyLimit, retryMs = 2_000 }: Options): Promise<CourseResult> {
  const unavailable = '지금은 AI로 만들 수 없어'
  if (!ask) return sampleCourse(request, unavailable)

  const person = createHmac('sha256', salt).update(ip).digest('hex')
  if (!(await takeUsage(person, PER_PERSON, now))) return sampleCourse(request, '오늘 만들 수 있는 횟수를 모두 썼습니다.')

  // 장소를 모두 읽으므로 한도를 확인한 뒤에 부른다.
  const candidates = await findCandidates(request)
  if (candidates.length < MIN_STOPS) return sampleCourse(request, '조건에 맞는 곳이 적어')

  const counted = (model: AskAi): AskAi => async (prompt) => {
    if (!(await takeUsage('ai', dailyLimit, now))) throw new DailyLimitError('하루 AI 한도를 모두 썼습니다')
    return model(prompt)
  }
  const countedAsk: AskAi = async (prompt) => {
    // 바쁘다는 답은 금방 오고 금방 풀린다. 다른 모델에 묻고, 그것도 바쁘면 잠시 뒤 한 번만 더 묻는다.
    for (const model of backup ? [ask, backup] : [ask]) {
      try {
        return await counted(model)(prompt)
      } catch (error) {
        if (!(error instanceof BusyError)) throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, retryMs))
    // 첫 모델은 하루 한도가 작아 이미 다 썼을 수 있다.
    return counted(backup ?? ask)(prompt)
  }
  try {
    return { source: 'ai', notice: null, ...(await planCourse(request, candidates, countedAsk)) }
  } catch (error) {
    if (error instanceof DailyLimitError) return sampleCourse(request, '오늘 준비된 AI 사용량이 모두 찼습니다.')
    console.error('코스 만들기 실패:', error instanceof Error ? error.message : error)
    return sampleCourse(request, unavailable)
  }
}
