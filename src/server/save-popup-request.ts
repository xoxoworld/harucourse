import { parsePopup } from '../lib/popup-request'
import { savePopup } from './popups'
import { withUser } from './with-user'

/** id가 있으면 바꾸고, 없으면 새로 만든다. */
export const savePopupRequest = (request: Request, id?: string) =>
  withUser(request, async (userId) => {
    const parsed = parsePopup(await request.json().catch(() => null), new Date())
    if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })
    const result = await savePopup(userId, parsed.value, id)
    return result.ok ? Response.json({ id: result.id }) : Response.json({ message: result.message }, { status: result.status })
  })
