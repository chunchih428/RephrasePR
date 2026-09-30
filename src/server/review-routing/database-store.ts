import {createHash} from 'node:crypto'

import {Prisma} from '@/generated/prisma'
import {
  normalizeOverallComment,
  normalizeReviewComments,
  type ReviewCommentInput,
  type ReviewSubmissionDecision,
  type SubmittedReviewComment,
} from '@/domain/review-comments'
import {prisma} from '@/server/db/prisma'
import {durableReviewStackPersistenceEnabled} from '@/server/reviewstack/database-persistence'
import {ReviewRoutingError} from './errors'

function viewStatus(status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED') {
  return status.toLowerCase() as 'pending' | 'in_review' | 'approved' | 'changes_requested'
}

export async function readPersistedReviewSnapshot(
  stackRevisionId: string,
  stableKeys: readonly string[],
  actorId: string,
) {
  if (!durableReviewStackPersistenceEnabled() || stableKeys.length === 0) {
    return {states: {}, submittedComments: {}, viewedFiles: {}}
  }
  const records = await prisma.reframedCommit.findMany({
    where: {
      stackRevisionId,
      stableKey: {in: [...stableKeys]},
    },
    select: {
      stableKey: true,
      humanReviewStates: {
        where: {actorId},
        take: 1,
        select: {
          status: true,
          version: true,
          updatedAt: true,
          events: {
            select: {id: true, occurredAt: true, comments: true},
            orderBy: {occurredAt: 'asc'},
          },
        },
      },
      reviewerFileReadingStates: {
        where: {actorId},
        select: {filePath: true},
      },
    },
  })
  const states: Record<string, {
    status: 'pending' | 'in_review' | 'approved' | 'changes_requested'
    version: number
    updatedAt: string
  }> = {}
  const submittedComments: Record<string, SubmittedReviewComment[]> = {}
  const viewedFiles: Record<string, string[]> = {}
  for (const record of records) {
    const stableKey = record.stableKey
    const reviewState = record.humanReviewStates[0]
    if (reviewState) {
      states[stableKey] = {
        status: viewStatus(reviewState.status),
        version: reviewState.version,
        updatedAt: reviewState.updatedAt.toISOString(),
      }
    }
    viewedFiles[stableKey] = record.reviewerFileReadingStates.map((readingState) => readingState.filePath)
    for (const event of reviewState?.events ?? []) {
      let comments: ReviewCommentInput[]
      try {
        comments = normalizeReviewComments(event.comments ?? [])
      } catch {
        continue
      }
      const submittedAt = event.occurredAt.toISOString()
      submittedComments[stableKey] = [
        ...(submittedComments[stableKey] ?? []),
        ...comments.map((comment, index) => ({
          ...comment,
          id: `${event.id}:${index}`,
          submittedAt,
        })),
      ]
    }
  }
  return {states, submittedComments, viewedFiles}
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

export async function setPersistedFileViewed(input: {
  stackRevisionId: string
  stableKey: string
  actorId: string
  filePath: string
  isViewed: boolean
}, preloadedTarget?: PersistedReviewTarget) {
  const target = preloadedTarget ?? await readPersistedReviewTarget(input.stackRevisionId, input.stableKey)
  const commit = target?.commit
  if (!target || !commit) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
  }
  if (target.revision.state !== 'VERIFIED') {
    throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'Reading progress requires a verified Stack Revision.')
  }
  if (input.isViewed) {
    const state = await prisma.reviewerFileReadingState.upsert({
      where: {
        actorId_reframedCommitId_filePath: {
          actorId: input.actorId,
          reframedCommitId: commit.id,
          filePath: input.filePath,
        },
      },
      update: {viewedAt: new Date()},
      create: {
        actorId: input.actorId,
        reframedCommitId: commit.id,
        filePath: input.filePath,
      },
    })
    return {filePath: state.filePath, isViewed: true as const, updatedAt: state.updatedAt.toISOString()}
  }
  await prisma.reviewerFileReadingState.deleteMany({
    where: {
      actorId: input.actorId,
      reframedCommitId: commit.id,
      filePath: input.filePath,
    },
  })
  return {filePath: input.filePath, isViewed: false as const, updatedAt: new Date().toISOString()}
}

export async function recordPersistedRephrasedCommitReview(input: {
  stackRevisionId: string
  stableKey: string
  actorId: string
  expectedVersion: number
  idempotencyKey: string
  decision: ReviewSubmissionDecision
  overallComment: string
  comments: readonly ReviewCommentInput[]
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
  if (commit.level === 'LOW' && input.decision === 'approve') {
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
  let comments: ReviewCommentInput[]
  let overallComment: string
  try {
    comments = normalizeReviewComments(input.comments)
    overallComment = normalizeOverallComment(input.overallComment)
  } catch (error) {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      error instanceof Error ? error.message : 'The review comments are invalid.',
    )
  }
  if (input.decision === 'comment' && comments.length === 0 && !overallComment) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'Add a comment before submitting a comment review.')
  }
  const requestSha256 = createHash('sha256').update(JSON.stringify({
    action: input.decision,
    comments,
    expectedVersion: input.expectedVersion,
    overallComment,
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
          submittedComments: normalizeReviewComments(replay.comments ?? []).map((comment, index) => ({
            ...comment,
            id: `${replay.id}:${index}`,
            submittedAt: replay.occurredAt.toISOString(),
          })),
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
    if (input.decision === 'approve' && state.status === 'APPROVED') {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'This Rephrased Commit is already approved.')
    }
    const resultingVersion = state.version + 1
    const toStatus = input.decision === 'approve'
      ? 'APPROVED' as const
      : state.status === 'PENDING'
        ? 'IN_REVIEW' as const
        : state.status
    const event = await transaction.humanReviewEvent.create({
      data: {
        humanReviewStateId: state.id,
        reviewRoundId: target.revision.reviewRoundId,
        stackRevisionId: target.revision.id,
        reframedCommitId: commit.id,
        actorId: input.actorId,
        routingVersion: state.routingVersion,
        action: input.decision === 'approve' ? 'APPROVE' : 'BEGIN_REVIEW',
        fromStatus: state.status,
        toStatus,
        overallComment: overallComment || null,
        comments: comments as Prisma.InputJsonValue,
        expectedVersion: state.version,
        resultingVersion,
        idempotencyKey: input.idempotencyKey,
        requestSha256,
      },
    })
    const updated = await transaction.humanReviewState.updateMany({
      where: {id: state.id, version: state.version},
      data: {status: toStatus, version: resultingVersion, lastEventId: event.id},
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
          action: input.decision === 'approve' ? 'human_review.approve' : 'human_review.comment',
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
          eventType: input.decision === 'approve' ? 'human_review.approved' : 'human_review.commented',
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
      status: viewStatus(toStatus),
      version: resultingVersion,
      updatedAt: event.occurredAt.toISOString(),
      submittedComments: comments.map((comment, index) => ({
        ...comment,
        id: `${event.id}:${index}`,
        submittedAt: event.occurredAt.toISOString(),
      })),
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 20_000,
  })
}

export async function approvePersistedRephrasedCommit(input: {
  stackRevisionId: string
  stableKey: string
  actorId: string
  expectedVersion: number
  idempotencyKey: string
}, preloadedTarget?: PersistedReviewTarget) {
  return recordPersistedRephrasedCommitReview({
    ...input,
    decision: 'approve',
    overallComment: '',
    comments: [],
  }, preloadedTarget)
}
