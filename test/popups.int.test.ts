import { afterAll, expect, test } from 'vitest'
import { DELETE, PUT } from '../src/app/api/popups/[id]/route'
import { POST } from '../src/app/api/popups/route'
import type { PopupInput } from '../src/lib/popup-request'
import { db } from '../src/server/db'
import { deletePopup, getPopup, listPopups, savePopup } from '../src/server/popups'
import { signIn } from './setup/auth'

afterAll(() => db.$disconnect())

const value: PopupInput = { title: '팝업', lat: 37.5446, lng: 127.0557, firstDay: '2026-12-20', lastDay: '2099-01-04', opens: 660, closes: 1200, url: 'https://a.kr/' }
const missing = '00000000-0000-4000-8000-000000000000'
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const ask = (headers: Headers | undefined, body?: object, method = 'POST') =>
  new Request('http://localhost:3100/api/popups', { method, headers, body: body && JSON.stringify(body) })
async function saved(userId: string, input = value) {
  const result = await savePopup(userId, input)
  if (!result.ok) throw new Error(result.message)
  return result.id
}

test('만들고 고치고 지운다. 끝나는 날이 늦은 것부터 준다', async () => {
  const { headers, user } = await signIn()
  const made = await POST(ask(headers, value))
  expect(made.status).toBe(200)
  const { id } = await made.json()
  const early = await saved(user.id, { ...value, lastDay: '2098-01-01' })
  expect((await listPopups(user.id)).map((popup) => popup.id)).toEqual([id, early])
  expect((await PUT(ask(headers, { ...value, title: '새 이름', opens: null, closes: null, url: '' }, 'PUT'), params(id))).status).toBe(200)
  expect(await getPopup(user.id, id)).toMatchObject({ title: '새 이름', opens: null, closes: null, url: null })
  expect((await DELETE(ask(headers, undefined, 'DELETE'), params(id))).status).toBe(204)
  expect(await getPopup(user.id, id)).toBeNull()
})

test('틀린 값은 400, 로그인하지 않으면 401이다', async () => {
  const { headers, user } = await signIn()
  const bad = await POST(ask(headers, { ...value, title: '' }))
  expect([bad.status, (await bad.json()).message]).toEqual([400, expect.stringContaining('이름')])
  expect((await POST(ask(undefined, value))).status).toBe(401)
  expect((await PUT(ask(undefined, value, 'PUT'), params(missing))).status).toBe(401)
  expect(await listPopups(user.id)).toEqual([])
})

test('남의 것과 없는 것은 똑같이 404이고 그대로 남는다', async () => {
  const [{ user: owner }, { headers }] = [await signIn(), await signIn()]
  const id = await saved(owner.id)
  const before = await getPopup(owner.id, id)
  for (const target of [id, missing, 'x']) {
    const change = await PUT(ask(headers, { ...value, title: '바꿈' }, 'PUT'), params(target))
    expect([change.status, await change.json()]).toEqual([404, { message: '등록한 팝업을 찾지 못했습니다.' }])
    expect((await DELETE(ask(headers, undefined, 'DELETE'), params(target))).status).toBe(404)
  }
  expect(await getPopup(owner.id, id)).toEqual(before)
})

test('50개까지 등록하고, 가득 차도 고칠 수 있다', async () => {
  const { user } = await signIn()
  await db.popup.createMany({ data: Array.from({ length: 49 }, () => ({ ...value, userId: user.id })) })
  const id = await saved(user.id)
  expect(await savePopup(user.id, value)).toEqual({ ok: false, status: 409, message: '팝업은 50개까지 등록할 수 있습니다. 끝난 팝업을 지우고 다시 등록해 주세요.' })
  expect(await savePopup(user.id, value, id)).toEqual({ ok: true, id })
})

test('탈퇴하면 함께 지워진다', async () => {
  const { user } = await signIn()
  const id = await saved(user.id)
  await db.user.delete({ where: { id: user.id } })
  expect(await db.popup.findUnique({ where: { id } })).toBeNull()
  expect(await deletePopup(user.id, id)).toBe(false)
})
