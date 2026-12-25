import { parseCourseRequest } from '../../../../lib/course-request'
import { sampleCourse } from '../../../../server/make-course'

/** 처음 온 사람이 결과를 미리 본다. AI를 부르지 않으므로 하루 횟수도 세지 않는다. */
export async function POST(request: Request) {
  const parsed = parseCourseRequest(await request.json().catch(() => null), new Date())
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })
  try {
    return Response.json(await sampleCourse(parsed.value, 'AI 없이 미리 골라 둔 곳으로 짠'))
  } catch (error) {
    console.error('예시 코스 실패:', error)
    return Response.json({ message: '지금은 예시 코스를 볼 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
