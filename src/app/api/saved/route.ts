import { parseSave } from '../../../lib/edit-request'
import { saveCourse } from '../../../server/saved-courses'
import { withUser } from '../../../server/with-user'

export const POST = (request: Request) =>
  withUser(request, async (userId) => {
    const parsed = parseSave(await request.json().catch(() => null), new Date())
    if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 })
    const result = await saveCourse(userId, parsed.value)
    return result.ok ? Response.json({ id: result.id }) : Response.json({ message: result.message }, { status: result.status })
  })
