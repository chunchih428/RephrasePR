import {afterEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => {
  const transaction = {
    humanReviewState: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    humanReviewEvent: {findUnique: vi.fn(), create: vi.fn()},
    auditEvent: {create: vi.fn()},
    outboxEvent: {create: vi.fn()},
  }
  return {
    transaction,
    prisma: {
      stackRevision: {findUnique: vi.fn()},
      humanReviewState: {findMany: vi.fn()},
      $transaction: vi.fn(async (operation: (client: typeof transaction) => unknown) => operation(transaction)),
    },
  }
})

vi.mock('@/server/db/prisma', () => ({prisma: mocks.prisma}))

import {approvePersistedRephrasedCommit} from './database-store'

function target(level: 'HIGH' | 'LOW' | 'UNCERTAIN' = 'HIGH') {
  return {
    id: 'stack-revision-1',
    state: 'VERIFIED',
    reviewRoundId: 'round-1',
    reviewRound: {
      activeStack: {stackRevisionId: 'stack-revision-1', version: 1},
      pullRequest: {repository: {id: 'repository-1', owner: 'owner', name: 'repository'}},
    },
    commits: [{id: 'database-commit-1', stableKey: 'commit-1', level}],
  }
}

describe('database human-review persistence', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it('atomically records an approval state, append-only event, audit, and outbox item', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.stackRevision.findUnique.mockResolvedValue(target())
    mocks.transaction.humanReviewState.findUnique.mockResolvedValue(null)
    mocks.transaction.humanReviewState.create.mockResolvedValue({
      id: 'human-review:1001:database-commit-1',
      status: 'PENDING',
      version: 0,
      routingVersion: 0,
    })
    mocks.transaction.humanReviewEvent.create.mockResolvedValue({
      id: 'event-1',
      toStatus: 'APPROVED',
      resultingVersion: 1,
      occurredAt: new Date('2026-09-27T10:00:00.000Z'),
    })
    mocks.transaction.humanReviewState.updateMany.mockResolvedValue({count: 1})
    mocks.transaction.auditEvent.create.mockResolvedValue({id: 'audit-1'})
    mocks.transaction.outboxEvent.create.mockResolvedValue({id: 'outbox-1'})

    const result = await approvePersistedRephrasedCommit({
      stackRevisionId: 'stack-revision-1',
      stableKey: 'commit-1',
      actorId: '1001',
      expectedVersion: 0,
      idempotencyKey: 'approval-key-0001',
    })

    expect(result).toMatchObject({status: 'approved', version: 1})
    expect(mocks.transaction.humanReviewEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reframedCommitId: 'database-commit-1',
        action: 'APPROVE',
        fromStatus: 'PENDING',
        toStatus: 'APPROVED',
        expectedVersion: 0,
        resultingVersion: 1,
      }),
    }))
    expect(mocks.transaction.humanReviewState.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {id: 'human-review:1001:database-commit-1', version: 0},
      data: expect.objectContaining({status: 'APPROVED', version: 1}),
    }))
    expect(mocks.transaction.auditEvent.create).toHaveBeenCalledOnce()
    expect(mocks.transaction.outboxEvent.create).toHaveBeenCalledOnce()
  })

  it('keeps low-level units on the Agent Check route', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.stackRevision.findUnique.mockResolvedValue(target('LOW'))

    await expect(approvePersistedRephrasedCommit({
      stackRevisionId: 'stack-revision-1',
      stableKey: 'commit-1',
      actorId: '1001',
      expectedVersion: 0,
      idempotencyKey: 'approval-key-0002',
    })).rejects.toMatchObject({code: 'INVALID_REQUEST'})
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled()
  })
})
