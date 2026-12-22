import { getAuth } from '../../../../server/auth'

const handler = (request: Request) => getAuth()?.handler(request) ?? new Response(null, { status: 404 })

export { handler as GET, handler as POST }
