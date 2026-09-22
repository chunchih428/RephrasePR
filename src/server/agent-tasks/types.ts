import type {SafeDiagnostic} from '@/server/reviewstack/errors'

export const AGENT_PROTOCOL_VERSION = '1.0' as const
export const AGENT_TASK_TOKEN_PREFIX = 'rst_task_' as const

export type AgentCapability = 'generate_stack'
export type AgentTaskState = 'open' | 'processing' | 'succeeded' | 'expired' | 'revoked'

export interface AgentTaskTarget {
  readonly repository: {
    readonly owner: string
    readonly name: string
  }
  readonly pullRequestNumber: number
  readonly reviewRoundId: string
  readonly baseSha: string
  readonly originalHeadSha: string
}

export interface AgentTaskEnvelope {
  readonly protocolVersion: typeof AGENT_PROTOCOL_VERSION
  readonly taskId: string
  readonly capability: AgentCapability
  readonly repository: AgentTaskTarget['repository']
  readonly pullRequestNumber: number
  readonly reviewRoundId: string
  readonly baseSha: string
  readonly originalHeadSha: string
  readonly classificationPolicyRef: string
  readonly schemaReferences: {
    readonly task: string
    readonly result: string
    readonly manifest: string
  }
  readonly resultArchive: {
    readonly mediaType: 'application/zip'
    readonly format: 'zip'
    readonly fileExtension: '.reviewstack'
  }
  readonly expiresAt: string
}

export interface AgentResultAttemptRecord {
  readonly attemptId: string
  readonly idempotencyKey: string
  readonly bundleSha256: string
  readonly submittedAt: string
  state: 'quarantined' | 'validating' | 'verified' | 'invalid'
  completedAt?: string
  publishedStackRevisionId?: string
  diagnostic?: SafeDiagnostic
}

export interface AgentTaskRecord {
  readonly envelope: AgentTaskEnvelope
  readonly createdBy: string
  readonly createdAt: string
  readonly tokenDigest: string
  state: AgentTaskState
  readonly attempts: AgentResultAttemptRecord[]
  publishedStackRevisionId?: string
}

export interface StackRevisionSummary {
  readonly id: string
  readonly taskId: string
  readonly reviewRoundId: string
  readonly revisionNumber: number
  readonly title: string
  readonly generator: {readonly name: string; readonly version: string}
  readonly unitCount: number
  readonly highCount: number
  readonly lowCount: number
  readonly uncertainCount: number
  readonly publishedAt: string
  readonly state: 'verified'
}

export interface ActiveStackSelection {
  readonly reviewRoundId: string
  readonly stackRevisionId: string
  readonly version: number
  readonly selectedBy: string
  readonly selectedAt: string
}
