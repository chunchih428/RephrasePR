'use server'

import {
  normalizeOverallComment,
  normalizeReviewComments,
  validateReviewCommentTargets,
  type ReviewSubmissionInput,
} from '@/domain/review-comments'
import type {RepositoryOperation} from '@/server/auth/contracts'
import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {
  ensurePersistedVerifiedArtifactStack,
  readPersistedReviewStackWorkspace,
} from '@/server/reviewstack/database-persistence'
import {readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {ReviewRoutingError} from './errors'
import {
  recordPersistedRephrasedCommitReview,
  readPersistedReviewTarget,
  setPersistedFileViewed,
} from './database-store'
import {getFixtureReviewRoutingRuntime} from './fixture-runtime'
import {requireReviewRuntime} from './http'

function normalizeSubmission(input: ReviewSubmissionInput) {
  try {
    return {
      comments: normalizeReviewComments(input.comments),
      overallComment: normalizeOverallComment(input.overallComment),
    }
  } catch (error) {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      error instanceof Error ? error.message : 'The review comments are invalid.',
    )
  }
}

export async function submitRephrasedCommitReview(input: ReviewSubmissionInput) {
  const submission = normalizeSubmission(input)
  if (input.decision === 'comment' && submission.comments.length === 0 && !submission.overallComment) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'Add a comment before submitting a comment review.')
  }
  const runtime = requireReviewRuntime(getFixtureReviewRoutingRuntime())
  const target = await runtime.targets.findCommit(input.reframedCommitId)
  if (!target) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
  }
  const outcome = await runtime.service.appendHumanReview({
    authorizationHeader: `Bearer ${FIXTURE_SESSION_TOKEN}`,
    reframedCommitId: target.reframedCommitId,
    target: {
      repository: target.repository,
      pullRequestNumber: target.pullRequestNumber,
      reviewRoundId: target.reviewRoundId,
      baseSha: target.baseSha,
      originalHeadSha: target.originalHeadSha,
      stackRevisionId: target.stackRevisionId,
      reframedCommitId: target.reframedCommitId,
    },
    action: input.decision === 'approve' ? 'approve' : 'start',
    comments: submission.comments,
    overallComment: submission.overallComment,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
  })
  return {
    status: outcome.record.state,
    version: outcome.record.version,
    updatedAt: outcome.record.updatedAt,
    submittedComments: submission.comments.map((comment, index) => ({
      ...comment,
      id: `${outcome.event.id}:${index}`,
      submittedAt: outcome.event.createdAt,
    })),
  }
}

async function authorizePersistedTarget(
  stackRevisionId: string,
  operation: RepositoryOperation,
  stableKey?: string,
  requiresApprover = false,
) {
  const target = await readPersistedReviewTarget(stackRevisionId, stableKey)
  if (!target) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
  }
  const authorization = getFixtureReviewRoutingRuntime()?.authorization
  if (!authorization) {
    throw new ReviewRoutingError('FIXTURE_MODE_DISABLED', 'Authenticated review submission is unavailable.')
  }
  const repository = target.revision.reviewRound.pullRequest.repository
  const access = await authorization.requireRepositoryAccess(
    `Bearer ${FIXTURE_SESSION_TOKEN}`,
    {owner: repository.owner, name: repository.name},
    operation,
  )
  if (requiresApprover && access.identity.providerUserId !== '1001') {
    throw new ReviewRoutingError('SENIOR_REVIEW_REQUIRED', 'The current user is not assigned as an approver.')
  }
  return {target, actorId: access.identity.providerUserId}
}

export async function submitPersistedRephrasedCommitReview(
  stackRevisionId: string,
  input: ReviewSubmissionInput,
) {
  const submission = normalizeSubmission(input)
  if (input.decision === 'comment' && submission.comments.length === 0 && !submission.overallComment) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'Add a comment before submitting a comment review.')
  }
  let authorization: Awaited<ReturnType<typeof authorizePersistedTarget>>
  try {
    authorization = await authorizePersistedTarget(
      stackRevisionId,
      'review:decide',
      input.reframedCommitId,
      input.decision === 'approve',
    )
  } catch (error) {
    if (!(error instanceof ReviewRoutingError) || error.code !== 'REVIEW_TARGET_NOT_FOUND') throw error
    const persisted = await ensurePersistedVerifiedArtifactStack(stackRevisionId)
    if (!persisted) {
      throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'The verified Stack Revision is not available for approval.')
    }
    authorization = await authorizePersistedTarget(
      stackRevisionId,
      'review:decide',
      input.reframedCommitId,
      input.decision === 'approve',
    )
  }
  const workspace = await readVerifiedWorkspace(stackRevisionId) ?? await readPersistedReviewStackWorkspace(stackRevisionId)
  const commit = workspace?.activeStack.commits.find((candidate) => candidate.id === input.reframedCommitId)
  if (!commit) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'The immutable review comment target is unavailable.')
  }
  try {
    validateReviewCommentTargets(submission.comments, commit.files)
  } catch (error) {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      error instanceof Error ? error.message : 'A review comment target is invalid.',
    )
  }
  return recordPersistedRephrasedCommitReview({
    stackRevisionId,
    stableKey: input.reframedCommitId,
    actorId: authorization.actorId,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
    decision: input.decision,
    overallComment: submission.overallComment,
    comments: submission.comments,
  }, authorization.target)
}

export async function setPersistedRephrasedCommitFileViewed(
  stackRevisionId: string,
  input: {reframedCommitId: string; filePath: string; isViewed: boolean},
) {
  if (
    typeof input.filePath !== 'string' ||
    !input.filePath ||
    input.filePath.length > 4_096 ||
    typeof input.isViewed !== 'boolean'
  ) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The Viewed file state is invalid.')
  }
  let authorization: Awaited<ReturnType<typeof authorizePersistedTarget>>
  try {
    authorization = await authorizePersistedTarget(
      stackRevisionId,
      'review:read',
      input.reframedCommitId,
    )
  } catch (error) {
    if (!(error instanceof ReviewRoutingError) || error.code !== 'REVIEW_TARGET_NOT_FOUND') throw error
    const persisted = await ensurePersistedVerifiedArtifactStack(stackRevisionId)
    if (!persisted) {
      throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'The verified Stack Revision is unavailable.')
    }
    authorization = await authorizePersistedTarget(
      stackRevisionId,
      'review:read',
      input.reframedCommitId,
    )
  }
  const workspace = await readVerifiedWorkspace(stackRevisionId) ?? await readPersistedReviewStackWorkspace(stackRevisionId)
  const commit = workspace?.activeStack.commits.find((candidate) => candidate.id === input.reframedCommitId)
  if (!commit?.files.some((file) => file.path === input.filePath)) {
    throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'The Viewed file is outside this Rephrased Commit.')
  }
  return setPersistedFileViewed({
    stackRevisionId,
    stableKey: input.reframedCommitId,
    actorId: authorization.actorId,
    filePath: input.filePath,
    isViewed: input.isViewed,
  }, authorization.target)
}
