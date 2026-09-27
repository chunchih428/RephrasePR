import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {
  hydratePersistedAgentTask,
  persistAgentTaskProgress,
} from '@/server/reviewstack/database-persistence'
import {readHostedGenerationJob, readHostedGenerationOutput, updateHostedGenerationJob} from './job-store'

export async function reconcileHostedGeneration(taskId: string) {
  const runtime = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
  const task = runtime.store.getTask(taskId) ?? await hydratePersistedAgentTask(runtime.store, taskId)
  const job = await readHostedGenerationJob(taskId)
  if (!job) return null

  if (job.stage === 'ready' || (job.stage === 'submitted' && task?.attempts.length === 0)) {
    const bundle = await readHostedGenerationOutput(taskId)
    await runtime.service.submitHostedResult({
      taskId,
      idempotencyKey: `hosted_generation_${taskId}`,
      originalName: `${taskId}.reviewstack`,
      body: bundle,
    })
    if (job.stage === 'ready') await updateHostedGenerationJob(taskId, 'submitted')
  }
  if (job.stage === 'submitted' || job.stage === 'ready') {
    await runtime.service.getTaskStatus(`Bearer ${FIXTURE_SESSION_TOKEN}`, taskId)
  }
  const current = runtime.store.getTask(taskId)
  if (current) await persistAgentTaskProgress(current)
  return readHostedGenerationJob(taskId)
}
