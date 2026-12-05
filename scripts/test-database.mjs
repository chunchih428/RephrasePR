import {spawnSync} from 'node:child_process'

// Explicit opt-in: never load a developer's .env or silently skip CI integration tests.
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL) {
  throw new Error('Set DATABASE_URL and DIRECT_URL to a disposable migrated test database.')
}
const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run',
  'src/server/db/clear-pull-request.integration.test.ts'], {
  stdio: 'inherit', env: {...process.env, RUN_DATABASE_INTEGRATION: 'true'},
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
