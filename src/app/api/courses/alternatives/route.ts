import { parseAlternatives } from '../../../../lib/edit-request'
import { findAlternatives } from '../../../../server/alternatives'
import { getUser } from '../../../../server/auth'
import { clientIp, personKey, takeUsage } from '../../../../server/usage'

/** 누를 때마다 장소를 모두 읽으므로, 되풀이해 불러 무료 DB를 다 쓰지 못하게 한다. */
const PER_PERSON = 40

export async function POST(request: Request) {
  const now = new Date()
  const parsed = parseAlternatives(await request.json().catch(() => null), now)
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })

  try {
    const salt = process.env.USAGE_SALT
    if (!salt) throw new Error('USAGE_SALT가 없습니다')
    if (!(await takeUsage(`swap:${personKey(clientIp(request), salt)}`, PER_PERSON, now))) {
      return Response.json({ message: '오늘 다른 곳을 찾을 수 있는 횟수를 모두 썼습니다.' }, { status: 429 })
    }
    const user = await getUser(request.headers)
    return Response.json({ places: await findAlternatives({ ...parsed.value, userId: user?.id }) })
  } catch (error) {
    console.error('다른 곳 찾기 실패:', error)
    return Response.json({ message: '지금은 다른 곳을 찾을 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
