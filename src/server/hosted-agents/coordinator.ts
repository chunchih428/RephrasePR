import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {
  hydratePersistedAgentTask,
  persistAgentTaskProgress,
} from '@/server/reviewstack/database-persistence'
import {readHostedAgentReview, readHostedGenerationJob, readHostedGenerationOutput, updateHostedGenerationJob} from './job-store'
import {publishVerifiedAgentReviewEvidence} from '@/server/reviewstack/attempt-store'

export async function reconcileHostedGeneration(taskId: string) {
  const runtime = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
  const job = await readHostedGenerationJob(taskId)
  let task = runtime.store.getTask(taskId)
  if (!task) {
    try {
      task = await hydratePersistedAgentTask(runtime.store, taskId)
    } catch {
      return job ? {
        ...job,
        stage: 'failed' as const,
        diagnostic: {
          code: 'TASK_UNAVAILABLE' as const,
          message: 'The durable background-task state is temporarily unavailable. Refresh to try again.',
        },
      } : null
    }
  }
  if (!job || !task) return job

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
  const verified = current?.attempts.find((attempt) => attempt.state === 'verified')
  if (verified) {
    const evidence = await readHostedAgentReview(taskId)
    if (evidence) await publishVerifiedAgentReviewEvidence(verified.attemptId, evidence)
  }
  if (current) await persistAgentTaskProgress(current)
  return readHostedGenerationJob(taskId)
}
