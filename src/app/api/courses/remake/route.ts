import { parseRemake } from '../../../../lib/edit-request'
import { getUser } from '../../../../server/auth'
import { aiOptions, remakeCourse } from '../../../../server/make-course'

// 코스 만들기와 같은 순서로 AI에 묻는다.
export const maxDuration = 90

export async function POST(request: Request) {
  const now = new Date()
  const parsed = parseRemake(await request.json().catch(() => null), now)
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })

  try {
    const user = await getUser(request.headers)
    const result = await remakeCourse(parsed.value, { ...aiOptions(request, now), userId: user?.id })
    return result.ok ? Response.json(result.course) : Response.json({ message: result.message }, { status: 409 })
  } catch (error) {
    console.error('다시 짜기 실패:', error)
    return Response.json({ message: '지금은 다시 짤 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
