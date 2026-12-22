import { NOT_FOUND, setShared } from '../../../../../server/saved-courses'
import { withUser } from '../../../../../server/with-user'

const share = (on: boolean) => (request: Request, { params }: RouteContext<'/api/saved/[id]/share'>) =>
  withUser(request, async (userId) => {
    const result = await setShared(userId, (await params).id, on)
    return result ? Response.json(result) : Response.json({ message: NOT_FOUND }, { status: 404 })
  })

export const PUT = share(true)
export const DELETE = share(false)
