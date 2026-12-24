import { buildCourse, MIN_STAY, type CoursePlace } from './course'
import type { CourseRequest, Taste } from './course-request'
import { cannotVisit } from './course-text'

export type PlaceName = { id: string; title: string; taste: Taste; address: string }

const orders = <T>(items: T[]): T[][] =>
  items.length < 2 ? [items] : items.flatMap((item, i) => orders(items.toSpliced(i, 1)).map((rest) => [item, ...rest]))

/** 꼭 갈 곳을 절대 다 갈 수 없으면 까닭을 준다. 빈 시간은 AI가 채울 자리라 문 열 때까지 얼마든지 기다린다고 본다. */
export function mustProblem({ date, start, end }: Pick<CourseRequest, 'date' | 'start' | 'end'>, places: CoursePlace[]): string | null {
  const problems = (order: CoursePlace[]) =>
    buildCourse({ date, start, end, places, maxWait: Infinity }, order.map(({ id }) => ({ placeId: id, stayMinutes: MIN_STAY }))).problems
  for (const place of places) {
    const [problem] = problems([place])
    if (problem) return `${cannotVisit(place.title, problem.reason)} 날짜나 시간을 바꾸거나 빼 주세요.`
  }
  return orders(places).some((order) => !problems(order).length) ? null : '꼭 갈 곳을 이 시간 안에 모두 갈 수 없습니다. 시간을 늘리거나 한 곳을 빼 주세요.'
}

const plain = (text: string) => text.replace(/\s+/g, '').toLowerCase()

/** 띄어쓰기와 대소문자를 가리지 않는다. 그 말로 시작하는 이름이 먼저다. 두 글자보다 짧으면 null. */
export function searchPlaces(places: PlaceName[], text: string): PlaceName[] | null {
  const query = plain(text)
  if (query.length < 2) return null
  const starts = ({ title }: PlaceName) => plain(title).startsWith(query)
  return places.filter(({ title }) => plain(title).includes(query)).sort((a, b) => Number(starts(b)) - Number(starts(a)))
}
