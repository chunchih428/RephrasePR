'use server'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {
  ensurePersistedVerifiedArtifactStack,
  persistActiveStackSelection,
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
  const github = getFixtureGitHubRuntime()
  if (!github) {
    throw new ReviewRoutingError('FIXTURE_MODE_DISABLED', 'Authenticated review submission is unavailable.')
  }
  const repository = target.revision.reviewRound.pullRequest.repository
  const access = await github.authorization.requireRepositoryAccess(
    `Bearer ${FIXTURE_SESSION_TOKEN}`,
    {owner: repository.owner, name: repository.name},
    'review:decide',
  )
  if (access.identity.providerUserId !== '1001') {
    throw new ReviewRoutingError('SENIOR_REVIEW_REQUIRED', 'The current user is not assigned as the Senior reviewer.')
  }
  return {target, actorId: access.identity.providerUserId}
}

export async function activatePersistedReviewStack(stackRevisionId: string, input: {
  idempotencyKey: string
}) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/.test(input.idempotencyKey)) {
    throw new ReviewRoutingError('INVALID_IDEMPOTENCY_KEY', 'A valid idempotency key is required.')
  }
  const persisted = await ensurePersistedVerifiedArtifactStack(stackRevisionId)
  if (!persisted) {
    throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'The verified Stack Revision is not available for activation.')
  }
  const {target, actorId} = await authorizePersistedTarget(stackRevisionId)
  if (target.revision.state !== 'VERIFIED') {
    throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'Only a verified Stack Revision can become active.')
  }
  const active = target.revision.reviewRound.activeStack
  if (active?.stackRevisionId === target.revision.id) {
    return {isActive: true, version: active.version}
  }
  const selectedAt = new Date().toISOString()
  await persistActiveStackSelection({
    reviewRoundId: target.revision.reviewRoundId,
    stackRevisionId: target.revision.id,
    version: (active?.version ?? 0) + 1,
    selectedBy: actorId,
    selectedAt,
  }, input.idempotencyKey)
  return {isActive: true, version: (active?.version ?? 0) + 1}
}

export async function submitPersistedRephrasedCommitReview(stackRevisionId: string, input: {
  reframedCommitId: string
  expectedVersion: number
  idempotencyKey: string
  decision: 'approve'
}) {
  const persisted = await ensurePersistedVerifiedArtifactStack(stackRevisionId)
  if (!persisted) {
    throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'The verified Stack Revision is not available for approval.')
  }
  const {actorId} = await authorizePersistedTarget(
    stackRevisionId,
    input.reframedCommitId,
  )
  return approvePersistedRephrasedCommit({
    stackRevisionId,
    stableKey: input.reframedCommitId,
    actorId,
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
  })
}
