import {afterEach, describe, expect, it, vi} from 'vitest'

import {fixtureQnnRound} from '@/server/github/fixture/fixture-data'
import {
  createHostedReviewStackGenerationTask,
  createReviewStackGenerationTask,
} from './actions'
import {getFixtureAgentTaskRuntime} from './fixture-runtime'

describe('createReviewStackGenerationTask', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('creates a real exact-target generate_stack task without exposing the fixture credential', async () => {
    const result = await createReviewStackGenerationTask({
      reviewRoundId: fixtureQnnRound.id,
      idempotencyKey: 'empty-stack-generate-0001',
    })
    const record = getFixtureAgentTaskRuntime()?.store.getTask(result.taskId)

    expect(result).toMatchObject({state: 'open'})
    expect(result).not.toHaveProperty('taskToken')
    expect(record?.envelope).toMatchObject({
      capability: 'generate_stack',
      repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
      pullRequestNumber: 42,
      reviewRoundId: fixtureQnnRound.id,
      baseSha: fixtureQnnRound.baseSha,
      originalHeadSha: fixtureQnnRound.originalHeadSha,
    })
  })

  it('fails closed before task creation when the local Gemini credential is absent', async () => {
    vi.stubEnv('REVIEW_STACK_DEPLOYMENT_TIER', 'local')
    vi.stubEnv('REVIEW_STACK_HOSTED_AGENT_MODE', 'gemini')
    vi.stubEnv('GEMINI_API_KEY', '')

    await expect(createHostedReviewStackGenerationTask({
      reviewRoundId: fixtureQnnRound.id,
      idempotencyKey: 'hosted-stack-generate-0001',
    })).rejects.toMatchObject({diagnostic: {code: 'HOSTED_AGENT_NOT_CONFIGURED'}})
  })

  it('keeps local Agent Tasks available when GitHub discovery uses database mode', () => {
    expect(getFixtureAgentTaskRuntime({
      REVIEW_STACK_DEPLOYMENT_TIER: 'local',
      REVIEW_STACK_GITHUB_MODE: 'database',
      REVIEW_STACK_AGENT_MODE: 'fixture',
    })).not.toBeNull()
  })
})
