import { deletePopup, NOT_FOUND } from '../../../../server/popups'
import { savePopupRequest } from '../../../../server/save-popup-request'
import { withUser } from '../../../../server/with-user'

type Context = RouteContext<'/api/popups/[id]'>

export const PUT = async (request: Request, { params }: Context) => savePopupRequest(request, (await params).id)

export const DELETE = (request: Request, { params }: Context) =>
  withUser(request, async (userId) =>
    (await deletePopup(userId, (await params).id)) ? new Response(null, { status: 204 }) : Response.json({ message: NOT_FOUND }, { status: 404 }))
