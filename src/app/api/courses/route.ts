import { parseCourseRequest } from '../../../lib/parse-course-request'
import { getUser } from '../../../server/auth'
import { aiOptions, makeCourse, makeCourseWith } from '../../../server/make-course'

// 가장 길면 첫 모델 12초, 다음 모델 25초씩 두 번이다. 바쁘다는 답을 받고 다시 묻는 시간도 더한다.
export const maxDuration = 90

export async function POST(request: Request) {
  const now = new Date()
  const parsed = parseCourseRequest(await request.json().catch(() => null), now)
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })

  try {
    const user = await getUser(request.headers)
    const options = { ...aiOptions(request, now), userId: user?.id }
    const { must } = parsed.value
    if (!must?.length) return Response.json(await makeCourse(parsed.value, options))
    const result = await makeCourseWith(must, parsed.value, options)
    return result.ok ? Response.json(result.course) : Response.json({ message: result.message }, { status: 409 })
  } catch (error) {
    console.error('코스 요청 실패:', error)
    return Response.json({ message: '지금은 코스를 만들 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
