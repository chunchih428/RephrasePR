import {spawn} from 'node:child_process'
import path from 'node:path'

import {readHostedGenerationJob, updateHostedGenerationJob} from './job-store'

const WORKER_TIMEOUT_MS = 5 * 60_000

export function spawnHostedGenerationWorker(taskId: string) {
  const tsxCli = path.resolve('node_modules', 'tsx', 'dist', 'cli.mjs')
  const allowed = new Set([
    'COMSPEC', 'GEMINI_API_KEY', 'LANG', 'LC_ALL', 'NODE_ENV', 'PATH', 'PATHEXT',
    'REVIEW_STACK_DATA_ROOT', 'REVIEW_STACK_DEPLOYMENT_TIER',
    'REVIEW_STACK_GEMINI_FALLBACK_MODELS', 'REVIEW_STACK_GEMINI_MODEL',
    'REVIEW_STACK_HOSTED_AGENT_MODE',
    'REVIEW_STACK_HOSTED_MAX_DIFF_BYTES', 'SYSTEMROOT', 'TEMP', 'TMP', 'TMPDIR', 'WINDIR',
  ])
  const workerEnvironment: NodeJS.ProcessEnv = {NODE_ENV: process.env.NODE_ENV ?? 'development'}
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.has(key.toUpperCase())) workerEnvironment[key] = value
  }
  const worker = spawn(
    process.execPath,
    [tsxCli, path.resolve('scripts', 'generate-hosted-reviewstack-worker.ts'), taskId],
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
      } else worker.kill('SIGKILL')
    }
    const job = await readHostedGenerationJob(taskId)
    if (job && !['ready', 'submitted', 'failed'].includes(job.stage)) {
      await updateHostedGenerationJob(taskId, 'failed', {
        code: 'HOSTED_GENERATION_TIMEOUT',
        message: 'Hosted generation exceeded the local five-minute wall-time limit.',
      })
    }
  }, WORKER_TIMEOUT_MS)
  timeout.unref()
  worker.once('exit', async (code) => {
    clearTimeout(timeout)
    if (code && code !== 0) {
      const job = await readHostedGenerationJob(taskId)
      if (job && !['ready', 'submitted', 'failed'].includes(job.stage)) {
        await updateHostedGenerationJob(taskId, 'failed', {
          code: 'BUNDLE_BUILD_FAILED',
          message: 'The isolated hosted-generation worker exited before producing a result.',
        })
      }
    }
  })
  worker.unref()
}
