import type { Area } from '../../../../../../lib/areas'
import { sampleRequest } from '../../../../../../lib/course-request'
import { parseCourseRequest } from '../../../../../../lib/parse-course-request'
import { sampleCourse } from '../../../../../../server/make-course'

/** 처음 온 사람이 결과를 미리 본다. AI를 부르지 않으므로 하루 횟수도 세지 않는다. 누구에게나 같은 코스라 CDN에 한 시간 둔다. */
export async function GET(request: Request, { params }: RouteContext<'/api/courses/sample/[area]/[date]'>) {
  const { area, date } = await params
  // 자정을 넘긴 화면에서는 오늘이 되므로 지난 시각이어도 받는다.
  const parsed = parseCourseRequest(sampleRequest(area as Area['id'], date), new Date(), { started: true })
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })
  // 물음표를 붙이거나 글자를 %로 바꿔 부르면 캐시를 지나 DB를 읽게 되므로 받지 않는다.
  if (request.url.includes('?') || !request.url.endsWith(`/api/courses/sample/${area}/${date}`)) return Response.json({ message: '주소를 확인해 주세요.' }, { status: 400 })
  try {
    return Response.json(await sampleCourse(parsed.value, 'AI 없이 미리 골라 둔 곳으로 짠'), { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } })
  } catch (error) {
    console.error('예시 코스 실패:', error)
    return Response.json({ message: '지금은 예시 코스를 볼 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
