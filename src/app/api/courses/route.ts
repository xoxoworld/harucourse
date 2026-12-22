import { parseCourseRequest } from '../../../lib/course-request'
import { createGemini } from '../../../server/gemini'
import { makeCourse } from '../../../server/make-course'

// Gemini를 최대 두 번, 25초씩 기다린다.
export const maxDuration = 60

export async function POST(request: Request) {
  const now = new Date()
  const parsed = parseCourseRequest(await request.json().catch(() => null), now)
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })

  const { GEMINI_API_KEY, GEMINI_MODEL, USAGE_SALT, DAILY_AI_LIMIT } = process.env
  try {
    const course = await makeCourse(parsed.value, {
      ask: GEMINI_API_KEY && USAGE_SALT ? createGemini(GEMINI_API_KEY, GEMINI_MODEL || 'gemini-3.5-flash-lite') : null,
      // Vercel이 이 헤더를 직접 채우므로 이용자가 바꿀 수 없다.
      ip: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '',
      now,
      salt: USAGE_SALT ?? '',
      dailyLimit: Number(DAILY_AI_LIMIT || 50),
    })
    return Response.json(course)
  } catch (error) {
    console.error('코스 요청 실패:', error)
    return Response.json({ message: '지금은 코스를 만들 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
