import {defineConfig, devices} from '@playwright/test'

const baseURL = process.env.REVIEW_STACK_SMOKE_ORIGIN ?? 'http://localhost:3000'
const origin = new URL(baseURL)
if (origin.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) ||
  origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  throw new Error('Browser fixture checks require a loopback HTTP origin.')
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  use: {baseURL, ...devices['Desktop Chrome'], trace: 'retain-on-failure', screenshot: 'only-on-failure'},
})
