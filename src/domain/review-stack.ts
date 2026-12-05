export type ReviewLevel = 'high' | 'low' | 'uncertain'
export type ReviewStatus =
  | 'senior-approved'
  | 'needs-senior-review'
  | 'needs-agent-check'
  | 'agent-checked'
  | 'agent-warning'

export type DiffLineKind = 'context' | 'addition' | 'deletion'

export interface DiffLine {
  oldLine: number | null
  newLine: number | null
  kind: DiffLineKind
  content: string
}

export interface ChangedFile {
  path: string
  additions: number
  deletions: number
  lines: DiffLine[]
}

export interface ReaderGuideConcept {
  term: string
  explanation: string
}

export interface ReaderGuide {
  summary: string
  whyItMatters?: string
  concepts: ReaderGuideConcept[]
}

export interface FileReaderGuide {
  path: string
  summary: string
  implementationDetails: Array<{
    subject: string
    explanation: string
  }>
  reviewFocus: string[]
}

export interface ReframedCommit {
  id: string
  sequence: number
  title: string
  purpose: string
  orderingReason: string
  level: ReviewLevel
  classificationReason: string
  risk: 'low' | 'medium' | 'high'
  status: ReviewStatus
  agentReview?: {
    verdict: 'passed' | 'failed' | 'unavailable'
    model: string
    summary: string
    reviewedAt: string
  }
  crossRoundState: 'added' | 'changed' | 'dependency-affected' | 'unchanged'
  dependencies: string[]
  reviewQuestions: string[]
  readerGuide?: ReaderGuide
  fileGuides?: FileReaderGuide[]
  files: ChangedFile[]
  hasDirection: boolean
  confidence: number
  treeSha?: string
}

export interface ReviewRound {
  id: string
  headSha: string
  baseSha: string
  label: string
  state: 'current' | 'historical'
  changedUnits: number
  reviewed: boolean
}

export interface StackRevision {
  id: string
  title: string
  generator: string
  createdAt: string
  verifiedTree: boolean
  finalTreeSha?: string
  lifecycle?: 'draft' | 'active'
  commits: ReframedCommit[]
}

export interface PullRequestWorkspace {
  repository: {
    owner: string
    name: string
    visibility: 'private' | 'public'
  }
  pullRequest: {
    number: number
    title: string
    author: string
    state: 'open' | 'draft' | 'closed' | 'merged'
    baseBranch: string
    headBranch: string
  }
  rounds: ReviewRound[]
  activeRoundId: string
  activeStack: StackRevision
}

export interface ReviewProgress {
  humanApproved: number
  humanTotal: number
  humanComplete: boolean
  seniorApproved: number
  seniorTotal: number
  seniorComplete: boolean
  agentChecked: number
  agentTotal: number
  agentComplete: boolean
  humanEscalations: number
  attention: number
  overallReady: boolean
}

export function getReviewProgress(commits: ReframedCommit[]): ReviewProgress {
  const senior = commits.filter((commit) => commit.level !== 'low' || commit.risk === 'high')
  const agent = commits.filter((commit) => commit.level === 'low' || commit.agentReview)
  const humanApproved = commits.filter((commit) => commit.status === 'senior-approved').length
  const seniorApproved = senior.filter((commit) => commit.status === 'senior-approved').length
  const agentChecked = agent.filter((commit) => commit.agentReview
    ? commit.agentReview.verdict === 'passed' : commit.status === 'agent-checked').length
  const humanEscalations = agent.filter((commit) => commit.status !== 'senior-approved' && (commit.agentReview
    ? commit.agentReview.verdict === 'failed' : commit.status === 'agent-warning')).length
  const seniorComplete = seniorApproved === senior.length
  const humanComplete = commits.length > 0 && humanApproved === commits.length
  const agentComplete = agentChecked === agent.length

  return {
    humanApproved,
    humanTotal: commits.length,
    humanComplete,
    seniorApproved,
    seniorTotal: senior.length,
    seniorComplete,
    agentChecked,
    agentTotal: agent.length,
    agentComplete,
    humanEscalations,
    attention: commits.filter((commit) => commit.status !== 'senior-approved').length,
    overallReady: humanComplete,
  }
}

export function getChangedLineCount(commit: ReframedCommit): number {
  return getChangedLineStats(commit).total
}

export function getChangedLineStats(commit: ReframedCommit) {
  const additions = commit.files.reduce((total, file) => total + file.additions, 0)
  const deletions = commit.files.reduce((total, file) => total + file.deletions, 0)

  return {additions, deletions, total: additions + deletions}
}
