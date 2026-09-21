import {spawn} from 'node:child_process'
import path from 'node:path'

import {readValidationAttempt, updateValidationAttempt} from './attempt-store'
import {REVIEWSTACK_LIMITS} from './contract'

export function spawnValidationWorker(attemptId: string) {
  const tsxCli = path.resolve('node_modules', 'tsx', 'dist', 'cli.mjs')
  const allowed = new Set([
    'COMSPEC',
    'LANG',
    'LC_ALL',
    'NODE_ENV',
    'PATH',
    'PATHEXT',
    'REVIEW_STACK_DATA_ROOT',
    'SYSTEMROOT',
    'TEMP',
    'TMP',
    'TMPDIR',
    'WINDIR',
  ])
  const workerEnvironment: NodeJS.ProcessEnv = {NODE_ENV: process.env.NODE_ENV ?? 'development'}
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.has(key.toUpperCase())) workerEnvironment[key] = value
  }
  const worker = spawn(
    process.execPath,
    [tsxCli, path.resolve('scripts', 'validate-reviewstack-worker.ts'), attemptId],
    {
      cwd: process.cwd(),
      detached: false,
      stdio: 'ignore',
      windowsHide: true,
      env: workerEnvironment,
    },
  )
  const timeout = setTimeout(async () => {
    if (worker.exitCode === null && worker.pid) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(worker.pid), '/t', '/f'], {
          stdio: 'ignore',
          windowsHide: true,
        }).unref()
      } else {
        worker.kill('SIGKILL')
      }
    }
    const attempt = await readValidationAttempt(attemptId)
    if (attempt?.state === 'validating') {
      await updateValidationAttempt(attemptId, {
        state: 'invalid',
        diagnostic: {
          code: 'VALIDATION_INTERNAL_ERROR',
          message: 'Validation exceeded the local worker wall-time limit.',
          details: {limitMs: REVIEWSTACK_LIMITS.workerTimeoutMs},
        },
      })
    }
  }, REVIEWSTACK_LIMITS.workerTimeoutMs)
  timeout.unref()
  worker.once('exit', async (code) => {
    clearTimeout(timeout)
    if (code && code !== 0) {
      const attempt = await readValidationAttempt(attemptId)
      if (attempt && attempt.state !== 'verified' && attempt.state !== 'invalid') {
        await updateValidationAttempt(attemptId, {
          state: 'invalid',
          diagnostic: {
            code: 'VALIDATION_INTERNAL_ERROR',
            message: 'The isolated validation worker exited before publishing a result.',
          },
        })
      }
    }
  })
  worker.unref()
}
