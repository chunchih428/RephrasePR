import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'

export type HostedGenerationStage =
  | 'queued'
  | 'preparing-source'
  | 'planning'
  | 'packaging'
  | 'reviewing'
  | 'ready'
  | 'submitted'
  | 'failed'

export interface HostedGenerationDiagnostic {
  readonly code:
    | 'HOSTED_AGENT_NOT_CONFIGURED'
    | 'SOURCE_UNAVAILABLE'
    | 'SOURCE_TOO_LARGE'
    | 'PROVIDER_UNAVAILABLE'
    | 'PROVIDER_OUTPUT_INVALID'
    | 'BUNDLE_BUILD_FAILED'
    | 'HOSTED_GENERATION_TIMEOUT'
    | 'TASK_REVOKED'
    | 'TASK_UNAVAILABLE'
  readonly message: string
}

export interface HostedGenerationJob {
  readonly protocolVersion: '1.0'
  readonly task: AgentTaskEnvelope
  readonly provider: 'gemini'
  readonly model: string
  readonly createdAt: string
  updatedAt: string
  stage: HostedGenerationStage
  diagnostic?: HostedGenerationDiagnostic
}

export interface HostedSourceSegment {
  readonly id: string
  readonly path: string
  readonly location: string
  readonly additions: number
  readonly deletions: number
}

export interface HostedStackPlanCommit {
  readonly id: string
  readonly title: string
  readonly purpose: string
  readonly orderingReason: string
  readonly reviewLevel: 'high' | 'low' | 'uncertain'
  readonly classificationReason: string
  readonly risk: 'low' | 'medium' | 'high'
  readonly dependencies: readonly string[]
  readonly reviewQuestions: readonly string[]
  readonly readerGuide: {
    readonly summary: string
    readonly whyItMatters?: string
    readonly concepts: readonly {
      readonly term: string
      readonly explanation: string
    }[]
  }
  readonly fileGuides: readonly {
    readonly path: string
    readonly summary: string
    readonly implementationDetails: readonly {
      readonly subject: string
      readonly explanation: string
    }[]
    readonly reviewFocus: readonly string[]
  }[]
  readonly confidence: number
  readonly assumptions: readonly string[]
  readonly segments: readonly string[]
  readonly files: readonly string[]
}

export interface HostedStackPlan {
  readonly title: string
  readonly summary: string
  readonly commits: readonly HostedStackPlanCommit[]
}
