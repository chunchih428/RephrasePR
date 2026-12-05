import {buildHostedReviewStackBundle} from './bundle-builder'
import {getHostedAgentConfiguration} from './configuration'
import {HostedGenerationError, safeHostedGenerationDiagnostic} from './errors'
import {
  readHostedGenerationJob,
  updateHostedGenerationJob,
  writeHostedGenerationOutput,
  writeHostedAgentReview,
} from './job-store'
import {generateGeminiStackPlan} from './gemini-provider'
import {loadHostedSourceContext} from './source-context'
import {reviewHostedCommits} from './commit-reviewer'

export async function runHostedGeneration(taskId: string) {
  const startedAt = Date.now()
  const job = await readHostedGenerationJob(taskId)
  if (!job) throw new Error('Hosted generation job not found.')
  const configuration = getHostedAgentConfiguration()
  if (!configuration || configuration.provider !== job.provider) {
    await updateHostedGenerationJob(taskId, 'failed', {
      code: 'HOSTED_AGENT_NOT_CONFIGURED',
      message: 'The configured hosted-agent provider is unavailable.',
    })
    return
  }

  try {
    await updateHostedGenerationJob(taskId, 'preparing-source')
    const source = await loadHostedSourceContext(job.task, configuration.maxDiffBytes)
    await updateHostedGenerationJob(taskId, 'planning')
    const generated = await generateGeminiStackPlan({
      configuration,
      task: job.task,
      changedFiles: source.changedFiles,
      segments: source.segments,
      unifiedDiff: source.unifiedDiff,
    })
    await updateHostedGenerationJob(taskId, 'packaging')
    const bundle = await buildHostedReviewStackBundle({
      task: job.task,
      model: generated.model,
      plan: generated.plan,
      source,
    })
    await writeHostedGenerationOutput(taskId, bundle)
    await updateHostedGenerationJob(taskId, 'reviewing')
    const evidence = await reviewHostedCommits({task: job.task, bundle, configuration,
      plan: generated.plan, source,
      timeoutMs: Math.min(90_000, Math.max(1, 5 * 60_000 - (Date.now() - startedAt) - 5_000))})
    await writeHostedAgentReview(taskId, evidence)
    await updateHostedGenerationJob(taskId, 'ready')
  } catch (error) {
    const diagnostic = safeHostedGenerationDiagnostic(error)
    await updateHostedGenerationJob(taskId, 'failed', diagnostic)
    if (!(error instanceof HostedGenerationError)) throw error
  }
}
