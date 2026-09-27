import {createHash} from 'node:crypto'

import {Prisma} from '@/generated/prisma'
import {prisma} from '@/server/db/prisma'
import {durableReviewStackPersistenceEnabled} from '@/server/reviewstack/database-persistence'
import {ReviewRoutingError} from './errors'

function viewStatus(status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED') {
  return status.toLowerCase() as 'pending' | 'in_review' | 'approved' | 'changes_requested'
}

export async function readPersistedHumanReviewStates(
  stackRevisionId: string,
  stableKeys: readonly string[],
  actorId: string,
) {
  if (!durableReviewStackPersistenceEnabled() || stableKeys.length === 0) return {}
  const records = await prisma.humanReviewState.findMany({
    where: {
      actorId,
      stackRevisionId,
      reframedCommit: {stableKey: {in: [...stableKeys]}},
    },
    include: {reframedCommit: {select: {stableKey: true}}},
  })
  return Object.fromEntries(records.map((record) => [record.reframedCommit.stableKey, {
    status: viewStatus(record.status),
    version: record.version,
    updatedAt: record.updatedAt.toISOString(),
  }]))
}

export async function readPersistedReviewTarget(stackRevisionId: string, stableKey?: string) {
  if (!durableReviewStackPersistenceEnabled()) return null
  const revision = await prisma.stackRevision.findUnique({
    where: {id: stackRevisionId},
    include: {
      reviewRound: {
        include: {
          activeStack: true,
          pullRequest: {include: {repository: true}},
        },
      },
      ...(stableKey === undefined ? {} : {
        commits: {where: {stableKey}, take: 1},
      }),
    },
  })
  if (!revision) return null
  const commit = 'commits' in revision ? revision.commits[0] : undefined
  if (stableKey !== undefined && !commit) return null
  return {revision, commit}
}

export type PersistedReviewTarget = NonNullable<Awaited<ReturnType<typeof readPersistedReviewTarget>>>

export async function approvePersistedRephrasedCommit(input: {
  stackRevisionId: string
  stableKey: string
  actorId: string
  expectedVersion: number
  idempotencyKey: string
}, preloadedTarget?: PersistedReviewTarget) {
  const target = preloadedTarget ?? await readPersistedReviewTarget(input.stackRevisionId, input.stableKey)
  const commit = target?.commit
  if (!target || !commit) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
  }
  if (
    target.revision.state !== 'VERIFIED' ||
    target.revision.reviewRound.activeStack?.stackRevisionId !== target.revision.id
  ) {
    throw new ReviewRoutingError(
      'STACK_NOT_ACTIVE',
      'This Stack Revision is not the current Active Stack and cannot be approved.',
    )
  }
  if (commit.level === 'LOW') {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      'Low-level review units require an Agent Check and do not require approval.',
    )
  }
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The expected review version is invalid.')
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/.test(input.idempotencyKey)) {
    throw new ReviewRoutingError('INVALID_IDEMPOTENCY_KEY', 'A valid idempotency key is required.')
  }
  const requestSha256 = createHash('sha256').update(JSON.stringify({
    action: 'approve',
    expectedVersion: input.expectedVersion,
    reviewRoundId: target.revision.reviewRoundId,
    stackRevisionId: target.revision.id,
    reframedCommitId: commit.id,
  })).digest('hex')
  const stateId = `human-review:${input.actorId}:${commit.id}`

  return prisma.$transaction(async (transaction) => {
    let state = await transaction.humanReviewState.findUnique({
      where: {actorId_reframedCommitId: {actorId: input.actorId, reframedCommitId: commit.id}},
    })
    if (state) {
      const replay = await transaction.humanReviewEvent.findUnique({
        where: {
          humanReviewStateId_idempotencyKey: {
            humanReviewStateId: state.id,
            idempotencyKey: input.idempotencyKey,
          },
        },
      })
      if (replay) {
        if (replay.requestSha256 !== requestSha256) {
          throw new ReviewRoutingError('IDEMPOTENCY_CONFLICT', 'The idempotency key was reused for a different review command.')
        }
        return {
          status: viewStatus(replay.toStatus),
          version: replay.resultingVersion,
          updatedAt: replay.occurredAt.toISOString(),
        }
      }
    } else {
      state = await transaction.humanReviewState.create({
        data: {
          id: stateId,
          reviewRoundId: target.revision.reviewRoundId,
          stackRevisionId: target.revision.id,
          reframedCommitId: commit.id,
          actorId: input.actorId,
        },
      })
    }
    if (state.version !== input.expectedVersion) {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'The review state changed before approval was submitted.')
    }
    if (state.status === 'APPROVED') {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'This Rephrased Commit is already approved.')
    }
    const resultingVersion = state.version + 1
    const event = await transaction.humanReviewEvent.create({
      data: {
        humanReviewStateId: state.id,
        reviewRoundId: target.revision.reviewRoundId,
        stackRevisionId: target.revision.id,
        reframedCommitId: commit.id,
        actorId: input.actorId,
        routingVersion: state.routingVersion,
        action: 'APPROVE',
        fromStatus: state.status,
        toStatus: 'APPROVED',
        expectedVersion: state.version,
        resultingVersion,
        idempotencyKey: input.idempotencyKey,
        requestSha256,
      },
    })
    const updated = await transaction.humanReviewState.updateMany({
      where: {id: state.id, version: state.version},
      data: {status: 'APPROVED', version: resultingVersion, lastEventId: event.id},
    })
    if (updated.count !== 1) {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'The review state changed before approval was committed.')
    }
    const repository = target.revision.reviewRound.pullRequest.repository
    await Promise.all([
      transaction.auditEvent.create({
        data: {
          repositoryId: repository.id,
          actorType: 'USER',
          actorId: input.actorId,
          action: 'human_review.approve',
          resourceType: 'reframed_commit',
          resourceId: commit.id,
          correlationId: input.idempotencyKey,
          deduplicationKey: `human-review:${state.id}:${input.idempotencyKey}`,
          requestSha256,
          safeMetadata: {
            reviewRoundId: target.revision.reviewRoundId,
            stackRevisionId: target.revision.id,
            resultingVersion,
          },
        },
      }),
      transaction.outboxEvent.create({
        data: {
          repositoryId: repository.id,
          aggregateType: 'human_review_state',
          aggregateId: state.id,
          eventType: 'human_review.approved',
          deduplicationKey: `human-review:${state.id}:${input.idempotencyKey}`,
          payload: {
            actorId: input.actorId,
            reviewRoundId: target.revision.reviewRoundId,
            stackRevisionId: target.revision.id,
            reframedCommitId: commit.id,
            resultingVersion,
          },
        },
      }),
    ])
    return {
      status: 'approved' as const,
      version: resultingVersion,
      updatedAt: event.occurredAt.toISOString(),
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 20_000,
  })
}
