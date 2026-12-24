/** "정보가 달라요"로 모인 알림을 많은 순서로 보여 준다. 읽기만 한다. 한 사람이 여러 번 알릴 수 있어 횟수는 사람 수가 아니다. 실행: npm run reports */
import { REPORT_KINDS, type ReportKind } from '../src/lib/report'
import { db } from '../src/server/db'

const reports = await db.placeReport.findMany({ orderBy: [{ count: 'desc' }, { lastAt: 'desc' }] })
const places = new Map((await db.place.findMany({ where: { contentId: { in: reports.map(({ placeId }) => placeId) } } })).map((place) => [place.contentId, place]))
console.table(reports.map(({ placeId, kind, count, lastAt }) => ({
  장소: places.get(placeId)?.title ?? '없어진 장소', 번호: placeId, 까닭: REPORT_KINDS[kind as ReportKind], 횟수: count,
  마지막: lastAt.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }), 영업시간: places.get(placeId)?.hoursText, 휴무일: places.get(placeId)?.restText,
})))
await db.$disconnect()
