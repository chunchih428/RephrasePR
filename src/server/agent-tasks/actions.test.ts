import {describe, expect, it} from 'vitest'

import {fixtureQnnRound} from '@/server/github/fixture/fixture-data'
import {createReviewStackGenerationTask} from './actions'
import {getFixtureAgentTaskRuntime} from './fixture-runtime'

describe('createReviewStackGenerationTask', () => {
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
})
