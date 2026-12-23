import { savePopupRequest } from '../../../server/save-popup-request'

export const POST = (request: Request) => savePopupRequest(request)
