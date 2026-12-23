import { expect, test } from 'vitest'
import { AREAS } from '../lib/areas'
import { createTourApi } from './tour-api'

const KEY = 'ab+c/d=='
const ok = (item: object[], totalCount = item.length) =>
  JSON.stringify({ response: { header: { resultCode: '0000' }, body: { items: item.length ? { item } : '', totalCount } } })
const listed = (id: number) => ({
  contentid: String(id), contenttypeid: '38', title: `가게${id}`, addr1: '서울', mapx: '127.05', mapy: '37.54',
  lclsSystm3: 'SH040300', modifiedtime: '20261214104245', firstimage: 'http://tong.visitkorea.or.kr/a.jpg', cpyrhtDivCd: 'Type3',
})
const api = (reply: (query: URLSearchParams, operation: string) => string | [number, string]) =>
  createTourApi(KEY, async (input) => {
    const url = new URL(String(input))
    const answer = reply(url.searchParams, url.pathname.split('/').pop()!)
    return typeof answer === 'string' ? new Response(answer) : new Response(answer[1], { status: answer[0] })
  }, { intervalMs: 0, retryMs: 1 })

test('list는 모든 쪽을 받는다', async () => {
  const tour = api((query) => {
    const from = (Number(query.get('pageNo')) - 1) * 100
    return ok(Array.from({ length: Math.min(100, 197 - from) }, (_, i) => listed(from + i)), 197)
  })
  const places = await tour.list(AREAS[0], 38)
  expect(places).toHaveLength(197)
  expect(places[0]).toEqual({
    contentId: '0', typeId: 38, title: '가게0', address: '서울', lat: 37.54, lng: 127.05, categoryCode: 'SH040300',
    modifiedTime: '20261214104245', imageUrl: 'https://tong.visitkorea.or.kr/a.jpg', imageLicense: 'Type3',
  })
})

test('받은 수가 totalCount와 다르면 멈춘다', async () => {
  await expect(api(() => ok([listed(1)], 2)).list(AREAS[0], 38)).rejects.toThrow(/개수/)
})

test('쪽 사이에 같은 곳이 겹치면 빠진 곳이 있다는 뜻이라 멈춘다', async () => {
  await expect(api(() => ok([listed(1), listed(1)])).list(AREAS[0], 38)).rejects.toThrow(/개수/)
})

test('한글을 꺾쇠로 감싼 제목은 태그로 보지 않는다', async () => {
  const tour = api(() => ok([{ opentimefood: '<b>&lt;평일&gt;</b> 11:00~21:00', restdatefood: '<주말>' }]))
  expect(await tour.detail('1', 39)).toEqual({ hoursText: '<평일> 11:00~21:00', restText: '<주말>' })
})

test('0곳은 오류가 아니다', async () => {
  expect(await api(() => ok([])).list(AREAS[0], 14)).toEqual([])
})

test('이용 조건을 모르는 사진은 받지 않는다', async () => {
  const tour = api(() => ok([{ ...listed(1), cpyrhtDivCd: '' }]))
  expect((await tour.list(AREAS[0], 38))[0]).toMatchObject({ imageUrl: null, imageLicense: null })
})

test.each([
  [39, 'opentimefood', 'restdatefood'],
  [38, 'opentime', 'restdateshopping'],
  [14, 'usetimeculture', 'restdateculture'],
  [12, 'usetime', 'restdate'],
])('detail은 분류 %i의 필드를 읽는다', async (typeId, hours, rest) => {
  const tour = api(() => ok([{ [hours]: '11:00~21:00<br>&nbsp;R&amp;D', [rest]: '연중무휴' }]))
  expect(await tour.detail('1', typeId)).toEqual({ hoursText: '11:00~21:00\nR&D', restText: '연중무휴' })
})

test('상세가 없으면 빈 글이다', async () => {
  expect(await api(() => ok([])).detail('1', 39)).toEqual({ hoursText: '', restText: '' })
})

test('응답에서 영업시간 필드가 없어지면 빈 값으로 넘기지 않고 멈춘다', async () => {
  await expect(api(() => ok([{ contentid: '1' }])).detail('1', 39)).rejects.toThrow(/opentimefood/)
})

const limited = (code: string): [number, string] =>
  [429, JSON.stringify({ OpenAPI_ServiceResponse: { cmmMsgHeader: { returnReasonCode: code } } })]

test('초당 제한에 걸리면 쉬었다가 다시 시도한다', async () => {
  let calls = 0
  const tour = api(() => (++calls < 3 ? limited('23') : ok([])))
  expect(await tour.detail('1', 39)).toEqual({ hoursText: '', restText: '' })
  expect(calls).toBe(3)
})

test('초당 제한이 이어지면 네 번째에 멈추고, 하루 한도면 바로 멈춘다', async () => {
  let calls = 0
  await expect(api(() => { calls += 1; return limited('23') }).detail('1', 39)).rejects.toThrow(/429/)
  expect(calls).toBe(4)
  calls = 0
  await expect(api(() => { calls += 1; return limited('22') }).detail('1', 39)).rejects.toThrow(/429/)
  expect(calls).toBe(1)
})

test('요청 사이에 간격을 둔다', async () => {
  const startedAt: number[] = []
  const tour = createTourApi(KEY, async () => { startedAt.push(performance.now()); return new Response(ok([])) }, { intervalMs: 40 })
  await Promise.all(['1', '2', '3'].map((id) => tour.detail(id, 39)))
  expect(startedAt[2] - startedAt[0]).toBeGreaterThanOrEqual(70)
})

test('오류에 키가 일부라도 남지 않는다', async () => {
  for (let pad = 0; pad <= 310; pad += 1) {
    const echo = `${'x'.repeat(pad)}${KEY} ${encodeURIComponent(KEY)}`
    for (const answer of [echo, [403, echo] as [number, string]]) {
      const message = await api(() => answer).detail('1', 39).catch((error: Error) => error.message)
      expect(message).not.toContain('ab')
    }
  }
})

test('동네의 반경 안에서 찾는다', async () => {
  const radii: (string | null)[] = []
  const tour = api((query) => { radii.push(query.get('radius')); return ok([]) })
  for (const id of ['seongsu', 'sangbong']) await tour.list(AREAS.find((area) => area.id === id)!, 39)
  expect(radii).toEqual(['1000', '3000'])
})
