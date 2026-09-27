'use server'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {
  ensurePersistedVerifiedArtifactStack,
} from '@/server/reviewstack/database-persistence'
import {ReviewRoutingError} from './errors'
import {
  approvePersistedRephrasedCommit,
  readPersistedReviewTarget,
} from './database-store'
import {getFixtureReviewRoutingRuntime} from './fixture-runtime'
import {requireReviewRuntime} from './http'

interface SubmitRephrasedCommitReviewInput {
  readonly reframedCommitId: string
  readonly expectedVersion: number
  readonly idempotencyKey: string
  readonly decision: 'approve'
}

export async function submitRephrasedCommitReview(input: SubmitRephrasedCommitReviewInput) {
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
    action: input.decision,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
  })
  return {
    status: outcome.record.state,
    version: outcome.record.version,
    updatedAt: outcome.record.updatedAt,
  }
}

async function authorizePersistedTarget(stackRevisionId: string, stableKey?: string) {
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
    'review:decide',
  )
  if (access.identity.providerUserId !== '1001') {
    throw new ReviewRoutingError('SENIOR_REVIEW_REQUIRED', 'The current user is not assigned as an approver.')
  }
  return {target, actorId: access.identity.providerUserId}
}

export async function submitPersistedRephrasedCommitReview(stackRevisionId: string, input: {
  reframedCommitId: string
  expectedVersion: number
  idempotencyKey: string
  decision: 'approve'
}) {
  let authorization: Awaited<ReturnType<typeof authorizePersistedTarget>>
  try {
    authorization = await authorizePersistedTarget(stackRevisionId, input.reframedCommitId)
  } catch (error) {
    if (!(error instanceof ReviewRoutingError) || error.code !== 'REVIEW_TARGET_NOT_FOUND') throw error
    const persisted = await ensurePersistedVerifiedArtifactStack(stackRevisionId)
    if (!persisted) {
      throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'The verified Stack Revision is not available for approval.')
    }
    authorization = await authorizePersistedTarget(stackRevisionId, input.reframedCommitId)
  }
  return approvePersistedRephrasedCommit({
    stackRevisionId,
    stableKey: input.reframedCommitId,
    actorId: authorization.actorId,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
  }, authorization.target)
}
