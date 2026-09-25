import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {readHostedGenerationJob, readHostedGenerationOutput, updateHostedGenerationJob} from './job-store'

export async function reconcileHostedGeneration(taskId: string) {
  const job = await readHostedGenerationJob(taskId)
  if (!job) return null
  const runtime = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())

  if (job.stage === 'ready') {
    const bundle = await readHostedGenerationOutput(taskId)
    await runtime.service.submitHostedResult({
      taskId,
      idempotencyKey: `hosted_generation_${taskId}`,
      originalName: `${taskId}.reviewstack`,
      body: bundle,
    })
    await updateHostedGenerationJob(taskId, 'submitted')
  }
  if (job.stage === 'submitted' || job.stage === 'ready') {
    await runtime.service.getTaskStatus(`Bearer ${FIXTURE_SESSION_TOKEN}`, taskId)
  }
  return readHostedGenerationJob(taskId)
}
