'use server'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureAgentTaskRuntime} from './fixture-runtime'
import {requireAgentFixtureRuntime} from './http'
import {getHostedAgentConfiguration} from '@/server/hosted-agents/configuration'
import {HostedGenerationError} from '@/server/hosted-agents/errors'
import {createHostedGenerationJob} from '@/server/hosted-agents/job-store'
import {spawnHostedGenerationWorker} from '@/server/hosted-agents/spawn-worker'
import {persistIssuedAgentTask} from '@/server/reviewstack/database-persistence'

export async function createReviewStackGenerationTask(input: {
  reviewRoundId: string
  idempotencyKey: string
}) {
  const runtime = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
  const result = await runtime.service.createTask(
    `Bearer ${FIXTURE_SESSION_TOKEN}`,
    input.reviewRoundId,
    input.idempotencyKey,
  )
  return {
    taskId: result.task.envelope.taskId,
    state: result.task.state,
    expiresAt: result.task.envelope.expiresAt,
  }
}

export async function createHostedReviewStackGenerationTask(input: {
  reviewRoundId: string
  idempotencyKey: string
}) {
  const configuration = getHostedAgentConfiguration()
  if (!configuration) {
    throw new HostedGenerationError({
      code: 'HOSTED_AGENT_NOT_CONFIGURED',
      message: 'Gemini hosted generation is not configured on this local server.',
    })
  }
  const runtime = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
  const result = await runtime.service.createTask(
    `Bearer ${FIXTURE_SESSION_TOKEN}`,
    input.reviewRoundId,
    input.idempotencyKey,
  )
  await persistIssuedAgentTask(result.task, input.idempotencyKey, {required: true})
  const job = await createHostedGenerationJob(result.task.envelope, configuration.model)
  if (result.created && job.stage === 'queued') {
    spawnHostedGenerationWorker(result.task.envelope.taskId)
  }
  return {
    taskId: result.task.envelope.taskId,
    state: result.task.state,
    expiresAt: result.task.envelope.expiresAt,
    provider: job.provider,
    model: job.model,
  }
}
