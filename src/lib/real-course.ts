import type { PlannedStop } from '../server/plan-course'
import { reschedule, toEditPlace } from './edit-course'
import { travelBetween, type Point, type Route, type Travel } from './travel'

/** 한 구간의 이름. 받은 길을 이 탭의 메모리에서만 찾을 때 쓴다. */
export const legKey = (from: Point, to: Point) => `${from.lat},${from.lng},${to.lat},${to.lng}`
/** null: 찾지 못한 구간. 다시 묻지 않는다. */
export type Routes = Record<string, Route | null>

/** late: 다음 시각보다 늦는 분. 다시 맞추지 못했을 때만 있다. */
export type ShownStop = PlannedStop & { late?: number }

/** 일찍 나오더라도 앞 장소에 머무는 가장 짧은 시간 */
const MIN_LEFT = 30

/** 실제 길로 이동 시간을 바꾸고, 늦는 곳이 있을 때만 시각을 다시 맞춘다. */
export function withRoutes(stops: PlannedStop[], { date, end }: { date: string; end: number }, routes: Routes): { stops: ShownStop[]; moved: boolean } {
  const real = (from: Point, to: Point): Travel | null => {
    const route = routes[legKey(from, to)]
    return route ? { mode: travelBetween(from, to).mode, minutes: route.minutes, transfers: route.transfers, exact: true } : null
  }
  const shown = stops.map((stop, i): ShownStop => {
    const travel = i ? real(stops[i - 1], stop) : null
    if (!travel) return stop
    const late = stops[i - 1].end + travel.minutes - stop.start
    return late > 0 ? { ...stop, travel, late } : { ...stop, travel }
  })
  if (!shown.some(({ late }) => late)) return { stops: shown, moved: false }
  const again = reschedule({ date, start: stops[0].start, end }, stops.map(toEditPlace), (from, to) => {
    // 어림보다 가까운 구간은 당기지 않는다. 당기면 문 열기를 오래 기다리게 되어 못 맞출 수 있다.
    const guess = travelBetween(from, to)
    return { ...guess, minutes: Math.max(guess.minutes, real(from, to)?.minutes ?? 0) }
  })
  if (again.ok) return { stops: again.stops.map((stop, i) => ({ ...stop, travel: shown[i].travel })), moved: true }
  // 닫는 시각이나 끝나는 시각에 걸려 미룰 수 없으면 앞 장소에서 일찍 나온다.
  const cuts = shown.map(({ start, end }, i) => {
    const cut = Math.ceil((shown[i + 1]?.late ?? 0) / 5) * 5
    return end - cut - start >= MIN_LEFT ? cut : 0
  })
  return {
    stops: shown.map(({ late, ...stop }, i) => ({ ...stop, end: stop.end - cuts[i], ...(late && !cuts[i - 1] && { late }) })),
    moved: cuts.some(Boolean),
  }
}

/** basis는 늘 보이는 설명, change는 화면 낭독기에도 알릴 일이다. */
export function routeNote({ stops, moved }: { stops: ShownStop[]; moved: boolean }) {
  const legs = stops.flatMap(({ travel }) => travel ?? [])
  const late = stops.flatMap((stop, i) => (stop.late ? [`${i + 1}번`] : []))
  if (!legs.some(({ exact }) => exact)) return { basis: legs.length ? '이동 시간은 거리로 어림한 값입니다.' : '', change: '' }
  return {
    basis: `이동 시간은 카카오맵에서 찾은 길 기준입니다.${legs.some(({ exact }) => !exact) ? ' “약”이 붙은 곳은 어림한 값입니다.' : ''}`,
    change: late.length ? `${late.join(', ')}까지 가는 길이 빠듯합니다. 앞 장소에서 조금 일찍 나오세요.` : moved ? '길이 어림보다 멀어 시각을 다시 맞췄습니다.' : '',
  }
}
