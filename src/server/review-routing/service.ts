import {createHash} from 'node:crypto'

import {normalizeOverallComment, normalizeReviewComments, type ReviewCommentInput} from '@/domain/review-comments'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {ReviewRoutingError} from './errors'
import {InMemoryReviewRoutingStore} from './in-memory-store'
import type {
  HumanReviewAction,
  ReviewRoleAuthorizationPort,
  ReviewRoutingTargetClaim,
  ReviewRoutingTargetPort,
} from './types'

const idempotencyPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/
const targetIdPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/
const shaPattern = /^[a-f0-9]{7,64}$/

function targetMatchesClaim(
  target: Awaited<ReturnType<ReviewRoutingTargetPort['findCommit']>> & object,
  claim: ReviewRoutingTargetClaim,
) {
  return (
    target.repository.owner === claim.repository.owner &&
    target.repository.name === claim.repository.name &&
    target.pullRequestNumber === claim.pullRequestNumber &&
    target.reviewRoundId === claim.reviewRoundId &&
    target.baseSha === claim.baseSha &&
    target.originalHeadSha === claim.originalHeadSha &&
    target.stackRevisionId === claim.stackRevisionId &&
    target.reframedCommitId === claim.reframedCommitId
  )
}

function requireIdempotencyKey(value: string | null) {
  if (!value || !idempotencyPattern.test(value)) {
    throw new ReviewRoutingError(
      'INVALID_IDEMPOTENCY_KEY',
      'A valid Idempotency-Key header is required.',
    )
  }
  return value
}

function normalizeReason(action: HumanReviewAction, value: string | undefined) {
  if (value === undefined) {
    if (action === 'changes_requested') {
      throw new ReviewRoutingError(
        'INVALID_REQUEST',
        'A reason is required when requesting changes.',
      )
    }
    return undefined
  }
  if (action !== 'changes_requested') {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      'A reason is accepted only when requesting changes.',
    )
  }
  const normalized = value.trim()
  if (normalized.length < 1 || normalized.length > 2_000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized)) {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      'The change request reason must contain 1 to 2000 safe text characters.',
    )
  }
  return normalized
}

export class ReviewRoutingService {
  constructor(
    private readonly authorization: RepositoryAuthorizationService,
    private readonly targets: ReviewRoutingTargetPort,
    private readonly roleAuthorization: ReviewRoleAuthorizationPort,
    private readonly store: InMemoryReviewRoutingStore,
  ) {}

  async appendHumanReview(input: {
    readonly authorizationHeader: string | null
    readonly reframedCommitId: string
    readonly target: ReviewRoutingTargetClaim
    readonly action: HumanReviewAction
    readonly reason?: string
    readonly overallComment?: string
    readonly comments?: readonly ReviewCommentInput[]
    readonly expectedVersion: number
    readonly acknowledgedHeadSha?: string
    readonly idempotencyKey: string | null
  }) {
    if (!targetIdPattern.test(input.reframedCommitId)) {
      throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
    }
    if (!['start', 'approve', 'changes_requested', 'reopen'].includes(input.action)) {
      throw new ReviewRoutingError('INVALID_REQUEST', 'The human review action is invalid.')
    }
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0) {
      throw new ReviewRoutingError('INVALID_REQUEST', 'The expected review version is invalid.')
    }
    const idempotencyKey = requireIdempotencyKey(input.idempotencyKey)
    const reason = normalizeReason(input.action, input.reason)
    const overallComment = normalizeOverallComment(input.overallComment)
    const comments = normalizeReviewComments(input.comments ?? [])
    if (input.acknowledgedHeadSha !== undefined && !shaPattern.test(input.acknowledgedHeadSha)) {
      throw new ReviewRoutingError('INVALID_REQUEST', 'The acknowledged Head SHA is invalid.')
    }

    await this.authorization.requireIdentity(input.authorizationHeader)
    const target = await this.targets.findCommit(input.reframedCommitId)
    if (!target) throw new ReviewRoutingError('REVIEW_TARGET_NOT_FOUND', 'Review unit not found.')
    const access = await this.authorization.requireRepositoryAccess(
      input.authorizationHeader,
      target.repository,
      'review:decide',
    )
    if (!targetMatchesClaim(target, input.target)) {
      throw new ReviewRoutingError(
        'REVIEW_TARGET_NOT_FOUND',
        'The exact review target could not be established.',
      )
    }
    if (!target.stackIsActive) {
      throw new ReviewRoutingError('STACK_NOT_ACTIVE', 'Human review requires the Active Stack.')
    }
    if (!target.stackIsVerified) {
      throw new ReviewRoutingError('STACK_NOT_VERIFIED', 'Human review requires a verified Stack Revision.')
    }
    if (target.originalLevel === 'low' && input.action !== 'start') {
      throw new ReviewRoutingError(
        'INVALID_REQUEST',
        'Low-level review units require an Agent Check unless an audited override changes routing.',
      )
    }
    if (input.action !== 'start' && !(await this.roleAuthorization.canSeniorReview(access.identity, target))) {
      throw new ReviewRoutingError(
        'SENIOR_REVIEW_REQUIRED',
        'The current user is not assigned or configured as an approver for this unit.',
      )
    }
    if (
      !target.isCurrentRound &&
      input.acknowledgedHeadSha !== target.originalHeadSha
    ) {
      throw new ReviewRoutingError(
        'HISTORICAL_SHA_ACKNOWLEDGEMENT_REQUIRED',
        'A decision on a historical round requires acknowledgement of its exact Head SHA.',
      )
    }

    const requestFingerprint = createHash('sha256').update(JSON.stringify({
      action: input.action,
      acknowledgedHeadSha: input.acknowledgedHeadSha ?? null,
      expectedVersion: input.expectedVersion,
      reason: reason ?? null,
      overallComment: overallComment || null,
      comments,
      target: {
        reviewRoundId: target.reviewRoundId,
        stackRevisionId: target.stackRevisionId,
        reframedCommitId: target.reframedCommitId,
        baseSha: target.baseSha,
        originalHeadSha: target.originalHeadSha,
      },
    })).digest('hex')

    return this.store.applyHumanReview({
      target,
      actorId: access.identity.providerUserId,
      action: input.action,
      ...(reason ? {reason} : {}),
      ...(overallComment ? {overallComment} : {}),
      ...(comments.length ? {comments} : {}),
      expectedVersion: input.expectedVersion,
      idempotencyKey,
      requestFingerprint,
    })
  }
}
