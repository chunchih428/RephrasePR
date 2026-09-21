import type {
  GitHubImportResultDto,
  GitHubPullRequestDto,
  GitHubRepositoryDto,
} from '@/server/github/dto'
import type {
  GitHubConnectionState,
  GitHubPullRequestSummary,
  GitHubRepository,
  PullRequestOverviewData,
  ReviewRoundHistoryItem,
} from '@/fixtures/github/types'

export interface RepositoryViewDefaults {
  readonly description?: string
  readonly defaultBranch?: string
  readonly openPullRequestCount?: number
  readonly activeReviewStackCount?: number
  readonly lastSyncedAt?: string
}

export function mapRepositoryDtoToView(
  repository: GitHubRepositoryDto,
  defaults: RepositoryViewDefaults = {},
): GitHubRepository {
  return {
    id: repository.id,
    owner: repository.owner,
    name: repository.name,
    fullName: `${repository.owner}/${repository.name}`,
    description:
      defaults.description ?? 'Authorized GitHub repository loaded through the read-only boundary.',
    visibility: repository.visibility,
    defaultBranch: defaults.defaultBranch ?? 'unknown',
    openPullRequestCount: defaults.openPullRequestCount ?? 0,
    activeReviewStackCount: defaults.activeReviewStackCount ?? 0,
    lastSyncedAt: defaults.lastSyncedAt ?? '',
    syncStatus: 'synced',
  }
}

export function mapPullRequestDtoToView(
  pullRequest: GitHubPullRequestDto,
  round?: GitHubImportResultDto['reviewRound'],
): GitHubPullRequestSummary {
  return {
    number: pullRequest.number,
    title: pullRequest.title,
    author: pullRequest.authorLogin,
    authorAvatarUrl: '',
    state: pullRequest.state,
    isDraft: pullRequest.draft,
    baseBranch: pullRequest.base.ref,
    headBranch: pullRequest.head.ref,
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    activeRoundId: round?.status === 'current' ? round.id : undefined,
    activeStackStatus: 'none',
    freshness: round?.status ?? 'current',
    seniorApproved: 0,
    seniorTotal: 0,
    agentChecked: 0,
    agentTotal: 0,
    openDirectionsCount: 0,
    updatedAt: pullRequest.updatedAt,
  }
}

export function mapImportResultDtoToOverview(
  result: GitHubImportResultDto,
): PullRequestOverviewData {
  const pullRequest = mapPullRequestDtoToView(result.pullRequest, result.reviewRound)
  const round: ReviewRoundHistoryItem = {
    id: result.reviewRound.id,
    headSha: result.reviewRound.originalHeadSha,
    baseSha: result.reviewRound.baseSha,
    label: result.reviewRound.status === 'current' ? 'Current' : 'Historical',
    state: result.reviewRound.status,
    committedAt: result.reviewRound.createdAt,
    author: result.pullRequest.authorLogin,
    commitMessage: 'Imported GitHub PR metadata at an exact Base/Head snapshot.',
    changedUnits: 0,
    addedUnits: 0,
    removedUnits: 0,
    unchangedUnits: 0,
    seniorApproved: 0,
    seniorTotal: 0,
    agentChecked: 0,
    agentTotal: 0,
    openDirectionsCount: 0,
  }

  return {
    repository: {
      owner: result.repository.owner,
      name: result.repository.name,
      visibility: result.repository.visibility,
      defaultBranch: result.pullRequest.base.ref,
    },
    pullRequest,
    currentHeadSha: result.pullRequest.head.sha,
    baseSha: result.pullRequest.base.sha,
    rounds: [round],
    attentionItems: [],
    accessState: 'granted',
  }
}

export function connectionStateForProblem(code: string): GitHubConnectionState {
  switch (code) {
    case 'AUTHENTICATION_REQUIRED':
      return 'disconnected'
    case 'REPOSITORY_ACCESS_DENIED':
      return 'access-denied'
    case 'GITHUB_RATE_LIMITED':
      return 'rate-limited'
    default:
      return 'access-denied'
  }
}
