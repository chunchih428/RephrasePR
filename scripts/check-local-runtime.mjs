import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

if (process.platform !== 'linux') throw new Error('Run the native Linux smoke on Linux; CI supplies an isolated runner.')
const dataRoot = await mkdtemp(path.join(tmpdir(), 'review-stack-native-'))
const port = 3107
const origin = `http://localhost:${port}`
const environment = {...process.env, PORT: String(port), REVIEW_STACK_APP_ORIGIN: origin,
  REVIEW_STACK_DEPLOYMENT_TIER: 'local', REVIEW_STACK_GITHUB_MODE: 'fixture', REVIEW_STACK_AGENT_MODE: 'fixture',
  REVIEW_STACK_REVIEW_MODE: 'fixture', REVIEW_STACK_DATA_ROOT: dataRoot, REVIEW_STACK_HOSTED_AGENT_MODE: 'disabled',
  DATABASE_URL: '', DIRECT_URL: '', GITHUB_TOKEN: '', GH_TOKEN: '', GEMINI_API_KEY: '',
  REVIEW_STACK_SMOKE_ORIGIN: origin}
const app = spawn(process.execPath, ['scripts/run-local.mjs'], {env: environment, detached: true, stdio: 'inherit'})
let exited = false
app.on('exit', () => {exited = true})
async function run(args) {
  const child = spawn(process.execPath, args, {env: environment, stdio: 'inherit'})
  const code = await new Promise((resolve, reject) => {child.on('error', reject); child.on('exit', resolve)})
  assert.equal(code, 0, 'A native Linux smoke command failed.')
}
try {
  await run(['scripts/wait-for-runtime.mjs', `${origin}/api/health`, '200'])
  assert(!exited, 'The local launcher exited before verification.')
  await run(['scripts/check-fixture-runtime.mjs'])
  const identity = JSON.parse(await readFile('fixtures/repository.json', 'utf8'))
  const roundId = `round-${identity.headSha.slice(0, 7)}`
  const response = await fetch(`${origin}/api/rounds/${roundId}/agent-tasks`, {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json',
      Authorization: 'Bearer fixture-session-reviewer', 'Idempotency-Key': 'native-linux-smoke-task-0001'},
    body: JSON.stringify({capability: 'generate_stack'}), signal: AbortSignal.timeout(15_000),
  })
  assert.equal(response.status, 201, 'The compiled local task broker must be available.')
  const task = await response.json()
  assert.equal(task.originalHeadSha, identity.headSha)
  const token = response.headers.get('Review-Stack-Task-Token')
  assert(token && token.length >= 20, 'A scoped task credential must be issued.')
  const taskBundle = await fetch(`${origin}/api/agent-tasks/${task.taskId}/bundle`, {
    headers: {Authorization: `Bearer ${token}`}, signal: AbortSignal.timeout(15_000),
  })
  assert.equal(taskBundle.status, 200)
  assert((await taskBundle.arrayBuffer()).byteLength > 0, 'The scoped task bundle must be readable.')
  if (process.env.REVIEW_STACK_BROWSER_SMOKE === '1') await run(['node_modules/@playwright/test/cli.js', 'test'])
  console.log('Native Linux passed: compiled loopback app, fixture worker, scoped task issue/pull, and optional browser.')
} finally {
  try {process.kill(-app.pid, 'SIGTERM')} catch {}
  for (let attempt = 0; attempt < 50 && !exited; attempt++) await delay(100)
  try {process.kill(-app.pid, 'SIGKILL')} catch {}
  await rm(dataRoot, {recursive: true, force: true})
}
