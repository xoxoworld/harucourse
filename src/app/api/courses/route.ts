import { parseCourseRequest } from '../../../lib/course-request'
import { createGemini } from '../../../server/gemini'
import { makeCourse } from '../../../server/make-course'

// Gemini를 최대 두 번, 25초씩 기다린다. 바쁘다는 답을 받고 다른 모델에 묻는 시간도 더한다.
export const maxDuration = 90

export async function POST(request: Request) {
  const now = new Date()
  const parsed = parseCourseRequest(await request.json().catch(() => null), now)
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })

  const { GEMINI_API_KEY, USAGE_SALT, DAILY_AI_LIMIT } = process.env
  try {
    const course = await makeCourse(parsed.value, {
      // 비교 결과는 docs/stage1b-result.md에 있다.
      ask: GEMINI_API_KEY && USAGE_SALT ? createGemini(GEMINI_API_KEY, 'gemini-helium') : null,
      backup: GEMINI_API_KEY ? createGemini(GEMINI_API_KEY, 'gemini-3.5-flash-lite') : undefined,
      // Vercel이 이 헤더를 직접 채우므로 이용자가 바꿀 수 없다.
      ip: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '',
      now,
      salt: USAGE_SALT ?? '',
      dailyLimit: Number(DAILY_AI_LIMIT || 400),
    })
    return Response.json(course)
  } catch (error) {
    console.error('코스 요청 실패:', error)
    return Response.json({ message: '지금은 코스를 만들 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
