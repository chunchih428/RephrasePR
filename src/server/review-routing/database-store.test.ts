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
      reframedCommit: {findMany: vi.fn()},
      reviewerFileReadingState: {upsert: vi.fn(), deleteMany: vi.fn()},
      $transaction: vi.fn(async (operation: (client: typeof transaction) => unknown) => operation(transaction)),
    },
  }
})

vi.mock('@/server/db/prisma', () => ({prisma: mocks.prisma}))

import {
  approvePersistedRephrasedCommit,
  readPersistedReviewSnapshot,
  recordPersistedRephrasedCommitReview,
  setPersistedFileViewed,
} from './database-store'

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

  it('atomically records comment review content without copying private text into audit or outbox', async () => {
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
      id: 'event-comment-1',
      toStatus: 'IN_REVIEW',
      resultingVersion: 1,
      occurredAt: new Date('2026-09-30T02:00:00.000Z'),
    })
    mocks.transaction.humanReviewState.updateMany.mockResolvedValue({count: 1})
    mocks.transaction.auditEvent.create.mockResolvedValue({id: 'audit-1'})
    mocks.transaction.outboxEvent.create.mockResolvedValue({id: 'outbox-1'})

    const result = await recordPersistedRephrasedCommitReview({
      stackRevisionId: 'stack-revision-1',
      stableKey: 'commit-1',
      actorId: '1001',
      expectedVersion: 0,
      idempotencyKey: 'comment-review-key-0001',
      decision: 'comment',
      overallComment: 'Please confirm the fallback behavior.',
      comments: [{
        scope: 'file',
        filePath: 'src/provider.cc',
        body: 'This helper should explain why the fallback is safe.',
      }],
    })

    expect(result).toMatchObject({status: 'in_review', version: 1})
    expect(result.submittedComments).toEqual([expect.objectContaining({
      id: 'event-comment-1:0',
      filePath: 'src/provider.cc',
    })])
    expect(mocks.transaction.humanReviewEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'BEGIN_REVIEW',
        toStatus: 'IN_REVIEW',
        overallComment: 'Please confirm the fallback behavior.',
        comments: [expect.objectContaining({body: 'This helper should explain why the fallback is safe.'})],
      }),
    }))
    expect(JSON.stringify(mocks.transaction.auditEvent.create.mock.calls)).not.toContain('fallback behavior')
    expect(JSON.stringify(mocks.transaction.outboxEvent.create.mock.calls)).not.toContain('fallback behavior')
  })

  it('reloads submitted comments with the reviewer state in one database read', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.reframedCommit.findMany.mockResolvedValue([{
      stableKey: 'commit-1',
      humanReviewStates: [{
        status: 'IN_REVIEW',
        version: 1,
        updatedAt: new Date('2026-09-30T02:00:00.000Z'),
        events: [{
          id: 'event-comment-1',
          occurredAt: new Date('2026-09-30T02:00:00.000Z'),
          comments: [{scope: 'file', filePath: 'src/provider.cc', body: 'Review this fallback.'}],
        }],
      }],
      reviewerFileReadingStates: [{filePath: 'src/provider.cc'}],
    }])

    const snapshot = await readPersistedReviewSnapshot('stack-revision-1', ['commit-1'], '1001')

    expect(snapshot.states).toEqual({
      'commit-1': {
        status: 'in_review',
        version: 1,
        updatedAt: '2026-09-30T02:00:00.000Z',
      },
    })
    expect(snapshot.submittedComments).toEqual({
      'commit-1': [expect.objectContaining({
        id: 'event-comment-1:0',
        body: 'Review this fallback.',
      })],
    })
    expect(snapshot.viewedFiles).toEqual({'commit-1': ['src/provider.cc']})
    expect(mocks.prisma.reframedCommit.findMany).toHaveBeenCalledOnce()
  })

  it('stores Viewed as an indexed personal row and removes it when unchecked', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('DATABASE_URL', 'postgresql://local/test')
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'database')
    mocks.prisma.stackRevision.findUnique.mockResolvedValue(target())
    mocks.prisma.reviewerFileReadingState.upsert.mockResolvedValue({
      filePath: 'src/provider.cc',
      updatedAt: new Date('2026-09-30T03:00:00.000Z'),
    })

    await expect(setPersistedFileViewed({
      stackRevisionId: 'stack-revision-1',
      stableKey: 'commit-1',
      actorId: '1001',
      filePath: 'src/provider.cc',
      isViewed: true,
    })).resolves.toMatchObject({filePath: 'src/provider.cc', isViewed: true})
    expect(mocks.prisma.reviewerFileReadingState.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: {actorId_reframedCommitId_filePath: {
        actorId: '1001',
        reframedCommitId: 'database-commit-1',
        filePath: 'src/provider.cc',
      }},
    }))

    await expect(setPersistedFileViewed({
      stackRevisionId: 'stack-revision-1',
      stableKey: 'commit-1',
      actorId: '1001',
      filePath: 'src/provider.cc',
      isViewed: false,
    })).resolves.toMatchObject({filePath: 'src/provider.cc', isViewed: false})
    expect(mocks.prisma.reviewerFileReadingState.deleteMany).toHaveBeenCalledOnce()
  })
})
