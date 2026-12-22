import { getUser } from './auth'

/** 로그인한 사람만 통과시킨다. 로그인하지 않았으면 401, DB가 멈추면 503. */
export async function withUser(request: Request, run: (userId: string) => Promise<Response>): Promise<Response> {
  try {
    const user = await getUser(request.headers)
    return user ? await run(user.id) : Response.json({ message: '로그인이 필요합니다.' }, { status: 401 })
  } catch (error) {
    console.error('저장한 코스 요청 실패:', error)
    return Response.json({ message: '지금은 할 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 })
  }
}
