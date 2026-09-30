import {ReviewRoutingError} from './errors'
import type {ReviewCommentInput} from '@/domain/review-comments'
import type {
  HumanReviewAction,
  HumanReviewEvent,
  HumanReviewRecord,
  HumanReviewState,
  ReviewOutboxEvent,
  ReviewRoutingTarget,
  SafeReviewAuditEvent,
} from './types'

interface ApplyHumanReviewInput {
  readonly target: ReviewRoutingTarget
  readonly actorId: string
  readonly action: HumanReviewAction
  readonly reason?: string
  readonly overallComment?: string
  readonly comments?: readonly ReviewCommentInput[]
  readonly expectedVersion: number
  readonly idempotencyKey: string
  readonly requestFingerprint: string
}

interface StoredOutcome {
  readonly requestFingerprint: string
  readonly event: HumanReviewEvent
  readonly record: HumanReviewRecord
}

function nextState(current: HumanReviewState, action: HumanReviewAction): HumanReviewState {
  if (action === 'start') {
    return current === 'pending' ? 'in_review' : current
  }
  if (action === 'approve') {
    if (current === 'approved') {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'This review unit is already approved.')
    }
    return 'approved'
  }
  if (action === 'changes_requested') {
    if (current === 'changes_requested') {
      throw new ReviewRoutingError('REVIEW_CONFLICT', 'Changes are already requested for this review unit.')
    }
    return 'changes_requested'
  }
  if (current !== 'approved' && current !== 'changes_requested') {
    throw new ReviewRoutingError('REVIEW_CONFLICT', 'Only a decided review can be reopened.')
  }
  return 'in_review'
}

export class InMemoryReviewRoutingStore {
  private readonly records = new Map<string, HumanReviewRecord>()
  private readonly outcomes = new Map<string, StoredOutcome>()
  private readonly reviewEvents: HumanReviewEvent[] = []
  private readonly auditEvents: SafeReviewAuditEvent[] = []
  private readonly outboxEvents: ReviewOutboxEvent[] = []
  private sequence = 0

  constructor(private readonly now: () => Date = () => new Date()) {}

  applyHumanReview(input: ApplyHumanReviewInput) {
    const recordKey = `${input.actorId}:${input.target.reframedCommitId}`
    const idempotencyKey = `${recordKey}:${input.idempotencyKey}`
    const prior = this.outcomes.get(idempotencyKey)
    if (prior) {
      if (prior.requestFingerprint !== input.requestFingerprint) {
        throw new ReviewRoutingError(
          'IDEMPOTENCY_CONFLICT',
          'The idempotency key was already used for a different review command.',
        )
      }
      return {...prior, created: false as const}
    }

    const current = this.records.get(recordKey)
    const currentVersion = current?.version ?? 0
    if (input.expectedVersion !== currentVersion) {
      throw new ReviewRoutingError(
        'REVIEW_CONFLICT',
        'The review state changed while the action was submitted.',
      )
    }

    const resultingState = nextState(current?.state ?? 'pending', input.action)
    const version = currentVersion + 1
    const createdAt = this.now().toISOString()
    const eventId = `review-event-${++this.sequence}`
    const event: HumanReviewEvent = Object.freeze({
      id: eventId,
      target: input.target,
      actorId: input.actorId,
      action: input.action,
      resultingState,
      version,
      ...(input.reason ? {reason: input.reason} : {}),
      ...(input.overallComment ? {overallComment: input.overallComment} : {}),
      ...(input.comments?.length ? {comments: input.comments} : {}),
      createdAt,
    })
    const record: HumanReviewRecord = Object.freeze({
      reframedCommitId: input.target.reframedCommitId,
      actorId: input.actorId,
      state: resultingState,
      version,
      updatedAt: createdAt,
    })
    const audit: SafeReviewAuditEvent = Object.freeze({
      id: `review-audit-${this.sequence}`,
      actorId: input.actorId,
      action: `human_review.${input.action}`,
      repository: `${input.target.repository.owner}/${input.target.repository.name}`,
      reviewRoundId: input.target.reviewRoundId,
      stackRevisionId: input.target.stackRevisionId,
      reframedCommitId: input.target.reframedCommitId,
      resultingState,
      version,
      createdAt,
    })
    const outbox: ReviewOutboxEvent = Object.freeze({
      id: `review-outbox-${this.sequence}`,
      type: `human_review.${input.action}`,
      actorId: input.actorId,
      reviewRoundId: input.target.reviewRoundId,
      stackRevisionId: input.target.stackRevisionId,
      reframedCommitId: input.target.reframedCommitId,
      version,
      createdAt,
    })

    // This synchronous fixture adapter models one database transaction: derived state,
    // append-only event, safe audit metadata, outbox event, and idempotency outcome.
    this.records.set(recordKey, record)
    this.reviewEvents.push(event)
    this.auditEvents.push(audit)
    this.outboxEvents.push(outbox)
    const outcome = Object.freeze({requestFingerprint: input.requestFingerprint, event, record})
    this.outcomes.set(idempotencyKey, outcome)
    return {...outcome, created: true as const}
  }

  getRecord(actorId: string, reframedCommitId: string) {
    return this.records.get(`${actorId}:${reframedCommitId}`) ?? null
  }

  events() {
    return [...this.reviewEvents]
  }

  audits() {
    return [...this.auditEvents]
  }

  outbox() {
    return [...this.outboxEvents]
  }
}
