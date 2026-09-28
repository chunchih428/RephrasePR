export const REVIEWSTACK_LIMITS = {
  compressedBytes: 10 * 1024 * 1024,
  expandedBytes: 40 * 1024 * 1024,
  memberBytes: 8 * 1024 * 1024,
  members: 35,
  pathLength: 128,
  workerTimeoutMs: 30_000,
} as const

export interface ReviewStackManifest {
  protocolVersion: '1.0'
  kind: 'review-stack'
  repository: {owner: string; name: string}
  pullRequestNumber: number
  baseSha: string
  originalHeadSha: string
  resultPath: 'agent-result.json'
  members: Array<{path: string; sha256: string; byteLength: number}>
}

export type BundleReviewLevel = 'high' | 'low' | 'uncertain'
export type BundleRisk = 'low' | 'medium' | 'high'

export interface AgentResultReaderGuide {
  summary: string
  whyItMatters?: string
  concepts: Array<{term: string; explanation: string}>
}

export interface AgentResultFileGuide {
  path: string
  summary: string
  implementationDetails: Array<{subject: string; explanation: string}>
  reviewFocus: string[]
}

export interface AgentResultCommit {
  id: string
  sequence: number
  title: string
  purpose: string
  orderingReason: string
  reviewLevel: BundleReviewLevel
  classificationReason: string
  risk: BundleRisk
  dependencies: string[]
  patchPath: string
  patchSha256: string
  reviewQuestions: string[]
  readerGuide: AgentResultReaderGuide
  fileGuides: AgentResultFileGuide[]
  confidence: number
  assumptions: string[]
}

export interface ReviewStackAgentResult {
  protocolVersion: '1.0'
  taskId: string
  generator: {name: string; version: string}
  stack: {
    title: string
    summary: string
    commits: AgentResultCommit[]
  }
}

export interface FixtureBinding {
  owner: string
  repository: string
  pullRequestNumber: number
  baseSha: string
  originalHeadSha: string
}

export interface ValidatedBundle {
  manifest: ReviewStackManifest
  result: ReviewStackAgentResult
  members: ReadonlyMap<string, Buffer>
}
