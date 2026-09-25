'use server'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureAgentTaskRuntime} from './fixture-runtime'
import {requireAgentFixtureRuntime} from './http'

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
