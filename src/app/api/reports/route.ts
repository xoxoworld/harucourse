import { z } from 'zod'
import { REPORT_KINDS, type ReportKind } from '../../../lib/report'
import { db } from '../../../server/db'
import { clientIp, personKey, takeUsage } from '../../../server/usage'

const PER_PERSON = 10
/** 팝업의 번호는 숫자가 아니다. 팝업은 등록한 사람이 직접 고치므로 받지 않는다. */
const reportSchema = z.object({ placeId: z.string().regex(/^\d{1,20}$/), kind: z.enum(Object.keys(REPORT_KINDS) as ReportKind[]) })

/** 계정이나 IP와 잇지 않고 장소와 까닭마다 횟수만 센다. */
export async function POST(request: Request) {
  const now = new Date()
  const parsed = reportSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ message: '무엇이 다른지 다시 골라 주세요.' }, { status: 400 })
  const { placeId, kind } = parsed.data

  try {
    const salt = process.env.USAGE_SALT
    if (!salt) throw new Error('USAGE_SALT가 없습니다')
    if (!(await takeUsage(`report:${personKey(clientIp(request), salt)}`, PER_PERSON, now))) {
      return Response.json({ message: '오늘 알릴 수 있는 횟수를 모두 썼습니다.' }, { status: 429 })
    }
    if (!(await db.place.count({ where: { contentId: placeId } }))) return Response.json({ message: '이 장소의 정보가 없어졌습니다.' }, { status: 404 })
    await db.placeReport.upsert({
      where: { placeId_kind: { placeId, kind } },
      create: { placeId, kind, count: 1, lastAt: now },
      update: { count: { increment: 1 }, lastAt: now },
    })
    return new Response(null, { status: 204 })
  } catch (error) {
    console.error('장소 정보 알림 실패:', error)
    return Response.json({ message: '지금은 알릴 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
