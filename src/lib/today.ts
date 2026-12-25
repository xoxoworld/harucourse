import { clock, kakaoRouteUrl, kakaoToUrl, travelText } from './course-text'
import type { ShownStop } from './real-course'

/** 코스 날짜의 0시(서울)부터 지난 분 */
export const minutesInto = (date: string, now: number) => Math.floor((now - Date.parse(`${date}T00:00:00+09:00`)) / 60_000)

export type Step = { label: string; title?: string; text: string; href?: string; to?: string }

/** 오늘 코스에서 지금 할 일. 다른 날이면 null. */
export function stepAt(stops: ShownStop[], minutes: number): Step | null {
  const last = stops.at(-1)
  if (!last || minutes < 0 || minutes >= 24 * 60) return null
  if (minutes >= last.end) return { label: '지금', text: '오늘 코스가 끝났습니다.' }
  const [first] = stops
  if (minutes < first.start) return { label: '첫 장소', title: first.title, text: `${clock(first.start)}에 시작합니다.`, href: kakaoToUrl(first), to: first.title }

  const next = stops.findIndex((stop) => stop.start > minutes)
  if (next < 0) return { label: '지금 있을 곳', title: last.title, text: `${clock(last.end)}에 코스가 끝납니다.` }
  const [here, there] = [stops[next - 1], stops[next]]
  const travel = there.travel!
  // 일찍 닿아 기다리지 않게 늦게 나선다. 길이 빠듯하면 머무는 시간이 끝나기 전에 나선다.
  const latest = there.start - travel.minutes
  // 어림한 시간이면 5분 단위로 앞당긴다.
  const leave = Math.max(here.start, travel.exact ? latest : Math.floor(latest / 5) * 5)
  const link = { href: kakaoRouteUrl(here, there, travel.mode), to: there.title }
  return minutes < leave
    ? { label: minutes < here.end ? '지금 있을 곳' : '출발 전까지 여유', title: here.title, text: travel.minutes ? `${clock(leave)}에 출발, ${there.title}까지 ${travelText(travel)}` : `${clock(leave)}부터 ${there.title}`, ...link }
    : { label: '이동할 시간', title: there.title, text: `${clock(there.start)}까지 도착, ${travelText(travel)}`, ...link }
}
