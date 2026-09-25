export type GitHubConnectionState =
  | 'connected'
  | 'disconnected'
  | 'installation-required'
  | 'loading'
  | 'empty'
  | 'access-denied'
  | 'rate-limited'

export type RepositorySyncStatus =
  | 'synced'
  | 'syncing'
  | 'rate-limited'
  | 'access-denied'
  | 'error'

export type PullRequestState = 'open' | 'closed' | 'merged'
export type RoundFreshness = 'current' | 'historical' | 'stale'
export type StackLifecycleStatus = 'verified' | 'draft' | 'none'

export interface GitHubInstallation {
  id: number
  accountName: string
  accountType: 'Organization' | 'User'
  avatarUrl: string
  repositoryCount: number
  installedAt: string
  permissions: {
    metadata: 'read'
    contents: 'read'
    pullRequests: 'read'
  }
}

export interface GitHubRepository {
  id: number | string
  owner: string
  name: string
  fullName: string
  description: string
  visibility: 'public' | 'private'
  defaultBranch: string
  openPullRequestCount: number
  activeReviewStackCount: number
  lastSyncedAt: string
  syncStatus: RepositorySyncStatus
  installationId?: number
  dataSource?: 'local-fixture'
  fixtureSourceUrl?: string
  referencedPrNumber?: number
  referencedPrTitle?: string
  isMirror?: boolean
  mirrorTargetUrl?: string
  upstreamBranch?: string
  lastMirrorSyncAt?: string
  mirrorHealth?: 'healthy' | 'syncing' | 'diverged' | 'lagging' | string
  mirrorType?: 'virtual-blobless' | 'pr-slice' | string
  localMirrorSize?: string
  upstreamSizeEstimated?: string
  storageSavingsPercent?: number
}

export interface GitHubPullRequestSummary {
  number: number
  title: string
  author: string
  authorAvatarUrl: string
  state: PullRequestState
  isDraft: boolean
  baseBranch: string
  headBranch: string
  baseSha: string
  headSha: string
  roundCount?: number
  activeRoundId?: string
  activeStackId?: string
  activeStackTitle?: string
  activeStackStatus: StackLifecycleStatus
  freshness: RoundFreshness
  staleReason?: string
  seniorApproved: number
  seniorTotal: number
  agentChecked: number
  agentTotal: number
  openDirectionsCount: number
  updatedAt: string
  createdAt?: string
  assignedToUser?: boolean
}

export interface RoundRephrasedCommit {
  id: string
  sequence: number
  title: string
  level: 'high' | 'low'
  status: 'senior-approved' | 'agent-checked' | 'pending' | 'draft'
  linesAdded?: number
  linesDeleted?: number
  purpose?: string
  orderingReason?: string
}

export interface RoundDirectionItem {
  id: string
  title: string
  status: 'open' | 'resolved'
  severity: 'high' | 'medium' | 'low'
  reviewer?: string
  description?: string
}

export interface ReviewRoundHistoryItem {
  id: string
  roundNumber?: number
  headSha: string
  baseSha: string
  label: string
  state: RoundFreshness
  committedAt: string
  author: string
  commitMessage: string
  changedUnits: number
  addedUnits: number
  removedUnits: number
  unchangedUnits: number
  activeStackId?: string
  activeStackTitle?: string
  activeStackGenerator?: string
  activeStackStatus?: 'verified' | 'draft' | 'none'
  seniorApproved: number
  seniorTotal: number
  agentChecked: number
  agentTotal: number
  openDirectionsCount: number
  staleReason?: string
  rephrasedCommits?: RoundRephrasedCommit[]
  directions?: RoundDirectionItem[]
}

export interface AttentionItem {
  id: string
  kind: 'senior-pending' | 'escalated' | 'stale-round' | 'failed-task'
  title: string
  description: string
  severity: 'high' | 'medium' | 'low'
  targetSha: string
  actionLabel: string
  targetHref?: string
}

export interface PullRequestOverviewData {
  repository: {
    owner: string
    name: string
    visibility: 'public' | 'private'
    defaultBranch: string
    dataSource?: 'local-fixture'
    fixtureSourceUrl?: string
    isMirror?: boolean
    mirrorTargetUrl?: string
  }
  pullRequest: GitHubPullRequestSummary
  currentHeadSha: string
  baseSha: string
  rounds: ReviewRoundHistoryItem[]
  attentionItems: AttentionItem[]
  accessState: 'granted' | 'lost' | 'rate-limited'
  lostAccessNotice?: {
    revokedAt: string
    reason: string
    helpText: string
  }
}
