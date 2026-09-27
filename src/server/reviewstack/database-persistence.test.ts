import {afterEach, describe, expect, it, vi} from 'vitest'

import type {AgentTaskRecord} from '@/server/agent-tasks/types'

const mocks = vi.hoisted(() => {
  const agentTask = {findUnique: vi.fn(), upsert: vi.fn()}
  const backgroundJob = {upsert: vi.fn()}
  const transaction = {
    stackRevision: {findUnique: vi.fn()},
    stackActivationEvent: {findUnique: vi.fn(), create: vi.fn()},
    activeStack: {findUnique: vi.fn(), upsert: vi.fn()},
  }
  return {
    transaction,
    prisma: {
      repository: {findUnique: vi.fn()},
      reviewRound: {upsert: vi.fn()},
      stackRevision: {findUnique: vi.fn()},
      agentTask,
      backgroundJob,
      $transaction: vi.fn(async (operation: Array<unknown> | ((client: typeof transaction) => unknown)) =>
        typeof operation === 'function' ? operation(transaction) : Promise.all(operation)),
    },
  }
})

vi.mock('@/server/db/prisma', () => ({prisma: mocks.prisma}))

import {
  durableReviewStackPersistenceEnabled,
  ensurePersistedVerifiedArtifactStack,
  persistIssuedAgentTask,
  readPersistedAgentTask,
} from './database-persistence'

const task: AgentTaskRecord = {
  envelope: {
    protocolVersion: '1.0',
    taskId: 'task_durable_0001',
    capability: 'generate_stack',
    repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
    pullRequestNumber: 860,
    reviewRoundId: 'round-480deda30d23',
    baseSha: '8'.repeat(40),
    originalHeadSha: '4'.repeat(40),
    classificationPolicyRef: 'https://reviewstack.local/policies/classification/reviewstack-default/1.0',
    schemaReferences: {
      task: 'https://reviewstack.local/schemas/agent/v1/task.schema.json',
      result: 'https://reviewstack.local/schemas/reviewstack/v1/agent-result.schema.json',
      manifest: 'https://reviewstack.local/schemas/reviewstack/v1/manifest.schema.json',
    },
    resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
    expiresAt: '2026-09-27T12:00:00.000Z',
  },
  createdBy: '1001',
  createdAt: '2026-09-27T11:00:00.000Z',
  tokenDigest: 'a'.repeat(64),
  state: 'open',
  attempts: [],
}

describe('database Review Stack persistence', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it('is opt-in to database GitHub mode and remains disabled in tests by default', () => {
    expect(durableReviewStackPersistenceEnabled({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://local/test',
      REVIEW_STACK_GITHUB_MODE: 'database',
    })).toBe(false)
    expect(durableReviewStackPersistenceEnabled({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://local/test',
      REVIEW_STACK_GITHUB_MODE: 'database',
    })).toBe(true)
  })

  it('writes an exact-SHA task and a source-free durable background job', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.repository.findUnique.mockResolvedValue({
      id: 'repository-1',
      pullRequests: [{id: 'pull-request-860'}],
    })
    mocks.prisma.reviewRound.upsert.mockResolvedValue({id: task.envelope.reviewRoundId})

    await persistIssuedAgentTask(task, 'durable-task-key-0001', {required: true})

    expect(mocks.prisma.agentTask.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        id: task.envelope.taskId,
        reviewRoundId: task.envelope.reviewRoundId,
        baseSha: task.envelope.baseSha,
        originalHeadSha: task.envelope.originalHeadSha,
      }),
    }))
    expect(mocks.prisma.backgroundJob.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        kind: 'hosted_review_stack_generation',
        payload: expect.objectContaining({
          taskId: task.envelope.taskId,
          baseSha: task.envelope.baseSha,
          originalHeadSha: task.envelope.originalHeadSha,
        }),
      }),
    }))
    const jobWrite = mocks.prisma.backgroundJob.upsert.mock.calls[0]
    expect(JSON.stringify(jobWrite)).not.toContain('tokenDigest')
    expect(JSON.stringify(jobWrite)).not.toContain('GEMINI_API_KEY')
  })

  it('rehydrates a completed task and immutable Stack Revision after a process restart', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.agentTask.findUnique.mockResolvedValue({
      id: task.envelope.taskId,
      capability: 'GENERATE_STACK',
      protocolVersion: task.envelope.protocolVersion,
      reviewRoundId: task.envelope.reviewRoundId,
      baseSha: task.envelope.baseSha,
      originalHeadSha: task.envelope.originalHeadSha,
      classificationPolicyRef: task.envelope.classificationPolicyRef,
      taskSchemaRef: task.envelope.schemaReferences.task,
      resultSchemaRef: task.envelope.schemaReferences.result,
      manifestSchemaRef: task.envelope.schemaReferences.manifest,
      tokenDigest: task.tokenDigest,
      createdBy: task.createdBy,
      createdAt: new Date(task.createdAt),
      expiresAt: new Date(task.envelope.expiresAt),
      state: 'OPEN',
      repository: {owner: task.envelope.repository.owner, name: task.envelope.repository.name},
      pullRequest: {githubNumber: task.envelope.pullRequestNumber},
      resultAttempts: [],
      publishedRevision: {
        id: 'attempt-published-1',
        taskId: task.envelope.taskId,
        reviewRoundId: task.envelope.reviewRoundId,
        revisionNumber: 1,
        title: 'Persisted review plan',
        generator: 'gemini',
        generatorVersion: '3.5',
        publishedAt: new Date('2026-09-27T11:05:00.000Z'),
        createdAt: new Date('2026-09-27T11:05:00.000Z'),
        commits: [{level: 'HIGH'}, {level: 'LOW'}],
      },
      reviewRound: {activeStack: null},
    })

    const persisted = await readPersistedAgentTask(task.envelope.taskId)

    expect(persisted?.task.state).toBe('succeeded')
    expect(persisted?.task.publishedStackRevisionId).toBe('attempt-published-1')
    expect(persisted?.revision).toMatchObject({
      id: 'attempt-published-1',
      revisionNumber: 1,
      unitCount: 2,
      highCount: 1,
      lowCount: 1,
    })
  })

  it('makes a verified Stack Revision active by default when a legacy round has no Active Stack', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.stackRevision.findUnique.mockResolvedValue({
      id: 'verified-stack-1',
      reviewRoundId: 'round-1',
      reviewRound: {activeStack: null},
    })
    mocks.transaction.stackRevision.findUnique.mockResolvedValue({
      id: 'verified-stack-1',
      reviewRoundId: 'round-1',
      state: 'VERIFIED',
    })
    mocks.transaction.stackActivationEvent.findUnique.mockResolvedValue(null)
    mocks.transaction.activeStack.findUnique.mockResolvedValue(null)

    const persisted = await ensurePersistedVerifiedArtifactStack('verified-stack-1')

    expect(persisted).toEqual({
      stackRevisionId: 'verified-stack-1',
      reviewRoundId: 'round-1',
      isActive: true,
      activeVersion: 1,
    })
    expect(mocks.transaction.activeStack.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        reviewRoundId: 'round-1',
        stackRevisionId: 'verified-stack-1',
        version: 1,
      }),
    }))
    expect(mocks.transaction.stackActivationEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        previousStackRevisionId: undefined,
        activatedVersion: 1,
        idempotencyKey: 'auto-activate:verified-stack-1',
      }),
    }))
  })
})
