import { deleteCourse, NOT_FOUND } from '../../../../server/saved-courses'
import { withUser } from '../../../../server/with-user'

export const DELETE = (request: Request, { params }: RouteContext<'/api/saved/[id]'>) =>
  withUser(request, async (userId) =>
    (await deleteCourse(userId, (await params).id)) ? new Response(null, { status: 204 }) : Response.json({ message: NOT_FOUND }, { status: 404 }))
