export const testDbUrl =
  process.env.DATABASE_URL_TEST ?? 'postgresql://harucourse:harucourse@localhost:5433/harucourse_test'

// 테스트는 테이블을 비우므로 개발 DB나 운영 DB에 붙으면 안 된다.
if (!new URL(testDbUrl).pathname.endsWith('_test')) {
  throw new Error('통합 테스트는 이름이 _test로 끝나는 DB에서만 실행합니다')
}
