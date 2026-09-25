'use server'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {ReviewRoutingError} from './errors'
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
