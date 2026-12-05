import {fileURLToPath} from 'node:url'

import {defineConfig} from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Git/process integration tests must not compete with an unbounded worker pool.
    maxWorkers: 2,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcovonly'],
      include: ['src/domain/**/*.ts', 'src/server/**/*.ts', 'src/security/**/*.ts', 'src/config/**/*.ts', 'src/cli/**/*.ts'],
      exclude: ['**/*.test.ts', '**/fixture/**', '**/fixtures/**'],
      thresholds: {
        lines: 77, statements: 75, branches: 65, functions: 84,
        'src/domain/**': {lines: 95, branches: 90, functions: 95},
        'src/security/**': {lines: 95, branches: 95, functions: 95},
        'src/server/auth/**': {lines: 80, branches: 70, functions: 80},
      },
    },
  },
})
