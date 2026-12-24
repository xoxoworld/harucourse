import { z } from 'zod'
import { MAX_PLACES } from '../../../../lib/edit-request'
import { findRoute } from '../../../../server/routes'
import { clientIp, personKey, takeUsage } from '../../../../server/usage'

/** 한 사람이 하루에 찾을 수 있는 구간 수. 코스 하나가 보통 3~5구간이다. */
const PER_PERSON = 100

/** 공유한 코스의 팝업은 번호로 찾을 수 없어 위치를 받는다. 길을 찾는 데만 쓰고, 서울과 가까운 곳만 받는다. */
const point = z.object({ lat: z.number().min(37.3).max(37.8), lng: z.number().min(126.6).max(127.4) })
const body = z.object({ legs: z.array(z.tuple([point, point])).min(1).max(MAX_PLACES - 1) })

export async function POST(request: Request) {
  const now = new Date()
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ message: '코스를 확인하지 못했습니다.' }, { status: 400 })

  try {
    const salt = process.env.USAGE_SALT
    if (!salt) throw new Error('USAGE_SALT가 없습니다')
    if (!(await takeUsage(`routes:${personKey(clientIp(request), salt)}`, PER_PERSON, now, { count: parsed.data.legs.length }))) {
      return Response.json({ message: '오늘 길을 찾을 수 있는 횟수를 모두 썼습니다.' }, { status: 429 })
    }
    const routes = await Promise.all(parsed.data.legs.map(([from, to]) => findRoute(from, to, now)))
    return Response.json({ routes }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('길 찾기 실패:', error)
    return Response.json({ message: '지금은 길을 찾을 수 없습니다.' }, { status: 503 })
  }
}
