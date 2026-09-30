import type {GitHubIdentity} from '@/server/auth/contracts'
import type {ReviewCommentInput} from '@/domain/review-comments'

export type HumanReviewState = 'pending' | 'in_review' | 'approved' | 'changes_requested'
export type HumanReviewAction = 'start' | 'approve' | 'changes_requested' | 'reopen'

export interface ReviewRoutingTarget {
  readonly repository: {readonly owner: string; readonly name: string}
  readonly pullRequestNumber: number
  readonly reviewRoundId: string
  readonly baseSha: string
  readonly originalHeadSha: string
  readonly isCurrentRound: boolean
  readonly stackRevisionId: string
  readonly stackIsActive: boolean
  readonly stackIsVerified: boolean
  readonly reframedCommitId: string
  readonly originalLevel: 'high' | 'low' | 'uncertain'
}

export type ReviewRoutingTargetClaim = Pick<
  ReviewRoutingTarget,
  | 'repository'
  | 'pullRequestNumber'
  | 'reviewRoundId'
  | 'baseSha'
  | 'originalHeadSha'
  | 'stackRevisionId'
  | 'reframedCommitId'
>

export interface HumanReviewEvent {
  readonly id: string
  readonly target: ReviewRoutingTarget
  readonly actorId: string
  readonly action: HumanReviewAction
  readonly resultingState: HumanReviewState
  readonly version: number
  readonly reason?: string
  readonly overallComment?: string
  readonly comments?: readonly ReviewCommentInput[]
  readonly createdAt: string
}

export interface HumanReviewRecord {
  readonly reframedCommitId: string
  readonly actorId: string
  readonly state: HumanReviewState
  readonly version: number
  readonly updatedAt: string
}

export interface SafeReviewAuditEvent {
  readonly id: string
  readonly actorId: string
  readonly action: `human_review.${HumanReviewAction}`
  readonly repository: string
  readonly reviewRoundId: string
  readonly stackRevisionId: string
  readonly reframedCommitId: string
  readonly resultingState: HumanReviewState
  readonly version: number
  readonly createdAt: string
}

export interface ReviewOutboxEvent {
  readonly id: string
  readonly type: `human_review.${HumanReviewAction}`
  readonly actorId: string
  readonly reviewRoundId: string
  readonly stackRevisionId: string
  readonly reframedCommitId: string
  readonly version: number
  readonly createdAt: string
}

export interface ReviewRoleAuthorizationPort {
  canSeniorReview(identity: GitHubIdentity, target: ReviewRoutingTarget): Promise<boolean>
}

export interface ReviewRoutingTargetPort {
  findCommit(reframedCommitId: string): Promise<ReviewRoutingTarget | null>
}
