import { AREAS } from '../../../../lib/areas'
import { listPlaces } from '../../../../server/candidates'

/** 누구에게나 같은 목록이라 CDN에 한 시간 둔다. */
export async function GET(request: Request, { params }: RouteContext<'/api/places/[area]'>) {
  const { area: id } = await params
  const area = AREAS.find((each) => each.id === id)
  // 물음표를 붙이거나 글자를 %로 바꿔 부르면 캐시를 지나 DB를 읽게 되므로 받지 않는다.
  if (!area || request.url.includes('?') || !request.url.endsWith(`/api/places/${area.id}`)) return Response.json({ message: '동네를 확인해 주세요.' }, { status: 400 })
  try {
    return Response.json(await listPlaces(area), { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } })
  } catch (error) {
    console.error('장소 목록 실패:', error)
    return Response.json({ message: '지금은 장소 목록을 받을 수 없습니다.' }, { status: 503 })
  }
}
