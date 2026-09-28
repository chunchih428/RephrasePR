import {describe, expect, it} from 'vitest'

import type {HostedGenerationJob} from '@/server/hosted-agents/types'
import {toUnavailableHostedTaskViewModel} from './view-model'

describe('hosted Agent Task view model', () => {
  it('renders an orphaned hosted job as revoked instead of reviving its cleared target', () => {
    const job: HostedGenerationJob = {
      protocolVersion: '1.0',
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      createdAt: '2026-09-28T01:00:00.000Z',
      updatedAt: '2026-09-28T01:05:00.000Z',
      stage: 'submitted',
      task: {
        protocolVersion: '1.0',
        taskId: 'task_cleared_hosted',
        capability: 'generate_stack',
        repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
        pullRequestNumber: 608,
        reviewRoundId: 'round-cleared',
        baseSha: '8'.repeat(40),
        originalHeadSha: '5'.repeat(40),
        classificationPolicyRef: 'policy',
        schemaReferences: {task: 'task', result: 'result', manifest: 'manifest'},
        resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
        expiresAt: '2026-09-28T02:00:00.000Z',
      },
    }

    const view = toUnavailableHostedTaskViewModel(job)

    expect(view.state).toBe('revoked')
    expect(view.hostedExecution?.stage).toBe('failed')
    expect(view.diagnostic).toMatchObject({code: 'TASK_REVOKED'})
    expect(view.revisionUrl).toBeUndefined()
  })
})
