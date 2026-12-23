import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] } },
      {
        test: {
          name: 'integration',
          include: ['test/**/*.int.test.ts'],
          globalSetup: ['test/setup/migrate.ts'],
          setupFiles: ['test/setup/use-test-db.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
})
