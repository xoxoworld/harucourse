import { defineConfig } from '@playwright/test'
import './test/setup/use-test-db'

const baseURL = 'http://localhost:3100'

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './test/setup/migrate.ts',
  use: { baseURL, viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' },
  webServer: {
    command: 'npx next dev --port 3100',
    url: baseURL,
    // 실제 키를 쓰지 않는다. DB와 로그인은 위에서 불러온 테스트용 값을 이어받는다. 지도 스크립트는 테스트마다 막거나 가짜로 바꾼다.
    env: { GEMINI_API_KEY: '', KAKAO_REST_API_KEY: '', NEXT_PUBLIC_KAKAO_MAP_KEY: '0'.repeat(32) },
  },
})
