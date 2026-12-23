import type { PopupInput } from '../lib/popup-request'
import { db } from './db'

const MAX_POPUPS = 50
export const NOT_FOUND = '등록한 팝업을 찾지 못했습니다.'

/** id가 있으면 그 팝업을 바꾼다. */
export async function savePopup(
  userId: string, value: PopupInput, id?: string,
): Promise<{ ok: true; id: string } | { ok: false; status: 404 | 409; message: string }> {
  if (id !== undefined) {
    const { count } = await db.popup.updateMany({ where: { id, userId }, data: value })
    return count ? { ok: true, id } : { ok: false, status: 404, message: NOT_FOUND }
  }
  // shortcut: 동시에 등록하면 한두 개 넘을 수 있다, 개수가 비용이 되면 잠금을 건다
  if ((await db.popup.count({ where: { userId } })) >= MAX_POPUPS) {
    return { ok: false, status: 409, message: `팝업은 ${MAX_POPUPS}개까지 등록할 수 있습니다. 끝난 팝업을 지우고 다시 등록해 주세요.` }
  }
  return { ok: true, id: (await db.popup.create({ data: { ...value, userId }, select: { id: true } })).id }
}

export const listPopups = (userId: string) => db.popup.findMany({ where: { userId }, orderBy: [{ lastDay: 'desc' }, { createdAt: 'desc' }] })

export const getPopup = (userId: string, id: string) => db.popup.findFirst({ where: { id, userId } })

export const deletePopup = async (userId: string, id: string) => (await db.popup.deleteMany({ where: { id, userId } })).count > 0
