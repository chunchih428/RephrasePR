import type {ValidationAttempt} from '@/server/reviewstack/attempt-store'
import type {FixtureBinding} from '@/server/reviewstack/contract'
import type {ReviewStackAgentResult} from '@/server/reviewstack/contract'
import type {AgentTaskTarget} from './types'
import type {GitHubIdentity} from '@/server/auth/contracts'

export interface AgentTaskTargetPort {
  findReviewRound(reviewRoundId: string): Promise<AgentTaskTarget | null>
}

export interface StackActivationAuthorizationPort {
  canActivate(identity: GitHubIdentity, target: AgentTaskTarget): Promise<boolean>
}

export interface QuarantineTaskResultInput {
  readonly taskId: string
  readonly binding: FixtureBinding
  readonly body: Buffer
  readonly originalName: string
}

export interface AgentResultValidationPort {
  quarantine(input: QuarantineTaskResultInput): Promise<{
    readonly attemptId: string
    readonly created: boolean
  }>
  readAttempt(attemptId: string): Promise<ValidationAttempt | null>
  readResult(attemptId: string): Promise<ReviewStackAgentResult | null>
}
