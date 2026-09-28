import {describe, expect, it} from 'vitest'

import type {AgentTaskRecord} from './types'
import {InMemoryAgentTaskStore} from './in-memory-store'

describe('InMemoryAgentTaskStore durable rehydration', () => {
  it('restores task, revision, and Active Stack projections without issuing a new token', () => {
    const store = new InMemoryAgentTaskStore()
    const task: AgentTaskRecord = {
      envelope: {
        protocolVersion: '1.0',
        taskId: 'task_restored_0001',
        capability: 'generate_stack',
        repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
        pullRequestNumber: 860,
        reviewRoundId: 'round-restored',
        baseSha: '8'.repeat(40),
        originalHeadSha: '4'.repeat(40),
        classificationPolicyRef: 'policy',
        schemaReferences: {task: 'task', result: 'result', manifest: 'manifest'},
        resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
      createdBy: '1001',
      createdAt: '2026-09-27T11:00:00.000Z',
      tokenDigest: 'a'.repeat(64),
      state: 'succeeded',
      attempts: [],
      publishedStackRevisionId: 'stack-restored',
    }
    const revision = {
      id: 'stack-restored',
      taskId: task.envelope.taskId,
      reviewRoundId: task.envelope.reviewRoundId,
      revisionNumber: 1,
      title: 'Restored Review Stack',
      generator: {name: 'Gemini', version: '3.5'},
      unitCount: 2,
      highCount: 1,
      lowCount: 1,
      uncertainCount: 0,
      publishedAt: '2026-09-27T11:05:00.000Z',
      state: 'verified' as const,
    }
    const active = {
      reviewRoundId: task.envelope.reviewRoundId,
      stackRevisionId: revision.id,
      version: 1,
      selectedBy: '1001',
      selectedAt: '2026-09-27T11:06:00.000Z',
    }

    store.restoreTask(task)
    store.restoreRevision(revision)
    store.restoreActiveStack(active)

    expect(store.getTask(task.envelope.taskId)).toBe(task)
    expect(store.getRevision(revision.id)).toEqual(revision)
    expect(store.getActiveStack(task.envelope.reviewRoundId)).toEqual(active)
  })

  it('revokes matching pull-request tasks and clears their round projections', () => {
    const store = new InMemoryAgentTaskStore()
    const task: AgentTaskRecord = {
      envelope: {
        protocolVersion: '1.0',
        taskId: 'task_cleared_0001',
        capability: 'generate_stack',
        repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
        pullRequestNumber: 608,
        reviewRoundId: 'round-cleared',
        baseSha: '8'.repeat(40),
        originalHeadSha: '5'.repeat(40),
        classificationPolicyRef: 'policy',
        schemaReferences: {task: 'task', result: 'result', manifest: 'manifest'},
        resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
      createdBy: '1001',
      createdAt: '2026-09-27T11:00:00.000Z',
      tokenDigest: 'a'.repeat(64),
      state: 'succeeded',
      attempts: [],
      publishedStackRevisionId: 'stack-cleared',
    }
    const revision = {
      id: 'stack-cleared',
      taskId: task.envelope.taskId,
      reviewRoundId: task.envelope.reviewRoundId,
      revisionNumber: 1,
      title: 'Cleared Review Stack',
      generator: {name: 'Gemini', version: '3.5'},
      unitCount: 1,
      highCount: 1,
      lowCount: 0,
      uncertainCount: 0,
      publishedAt: '2026-09-27T11:05:00.000Z',
      state: 'verified' as const,
    }
    const active = {
      reviewRoundId: task.envelope.reviewRoundId,
      stackRevisionId: revision.id,
      version: 1,
      selectedBy: '1001',
      selectedAt: '2026-09-27T11:06:00.000Z',
    }

    store.restoreTask(task)
    store.restoreRevision(revision)
    store.restoreActiveStack(active)

    const snapshots = store.revokePullRequestTasks({
      repository: {owner: 'ONNXRUNTIME', name: 'ONNXRUNTIME-QNN'},
      pullRequestNumber: 608,
    })
    store.clearReviewRounds([task.envelope.reviewRoundId])

    expect(store.getTask(task.envelope.taskId)?.state).toBe('revoked')
    expect(store.getRevision(revision.id)).toBeNull()
    expect(store.getActiveStack(task.envelope.reviewRoundId)).toBeNull()

    store.restoreRevokedTasks(snapshots)
    expect(store.getTask(task.envelope.taskId)?.state).toBe('succeeded')
  })
})
