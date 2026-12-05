export type AgentTaskState =
  | 'open'
  | 'processing'
  | 'succeeded'
  | 'expired'
  | 'revoked'

export interface AgentTaskMilestone {
  id: string
  label: string
  description: string
  at?: string
  elapsed: string
  state: 'complete' | 'current' | 'pending' | 'failed'
}

export interface AgentTaskDiagnostic {
  code: string
  message: string
  details: Array<{label: string; value: string}>
}

export interface AgentTaskViewModel {
  id: string
  capability: 'generate_stack'
  state: AgentTaskState
  repository: string
  pullRequestNumber: number
  baseSha: string
  originalHeadSha: string
  protocolVersion: '1.0'
  createdAt: string
  expiresAt: string
  cliCommand: string
  hostedExecution?: {
    provider: 'gemini'
    model: string
    stage: 'queued' | 'preparing-source' | 'planning' | 'packaging' | 'reviewing' | 'ready' | 'submitted' | 'failed'
  }
  autoRefresh?: boolean
  milestones: AgentTaskMilestone[]
  diagnostic?: AgentTaskDiagnostic
  revisionUrl?: string
}
