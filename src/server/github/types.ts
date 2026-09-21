export type RepositoryVisibility = 'public' | 'private'

export interface RepositoryLocator {
  readonly owner: string
  readonly name: string
}

export interface InstallationRepositoryLocator extends RepositoryLocator {
  readonly githubRepositoryId: string
  readonly installationId: string
}

export interface GitHubRepositoryRef extends RepositoryLocator {
  readonly githubRepositoryId: string
  readonly installationId: string
  readonly visibility: RepositoryVisibility
}

export type PullRequestState = 'open' | 'closed' | 'merged'

export interface GitRefSnapshot {
  readonly ref: string
  readonly sha: string
}

export interface GitHubPullRequestSnapshot {
  readonly githubPullRequestId: string
  readonly number: number
  readonly title: string
  readonly authorLogin: string
  readonly state: PullRequestState
  readonly draft: boolean
  readonly base: GitRefSnapshot
  readonly head: GitRefSnapshot
  readonly updatedAt: string
}

export interface PullRequestRecord {
  readonly id: string
  readonly repository: GitHubRepositoryRef
  readonly snapshot: GitHubPullRequestSnapshot
  readonly latestReviewRoundId: string
}

export interface ReviewRoundRecord {
  readonly id: string
  readonly pullRequestId: string
  readonly baseSha: string
  readonly originalHeadSha: string
  readonly createdAt: string
}

export interface ReviewRoundView extends ReviewRoundRecord {
  readonly status: 'current' | 'historical'
}

export interface SynchronizePullRequestResult {
  readonly pullRequest: PullRequestRecord
  readonly reviewRound: ReviewRoundRecord
  readonly roundCreated: boolean
}

export function repositoryKey(locator: RepositoryLocator) {
  return `${locator.owner.toLowerCase()}/${locator.name.toLowerCase()}`
}

export function assertRepositoryLocator(locator: RepositoryLocator) {
  const owner = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/
  const repository = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/
  if (!owner.test(locator.owner) || !repository.test(locator.name)) {
    throw new Error('Repository owner or name is invalid.')
  }
}

export function assertGitObjectId(value: string) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)) {
    throw new Error('Git object ID must be a lowercase SHA-1 or SHA-256 value.')
  }
}

export function assertPullRequestNumber(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error('Pull request number must be a positive safe integer.')
  }
}

export function assertPullRequestSnapshot(snapshot: GitHubPullRequestSnapshot) {
  assertPullRequestNumber(snapshot.number)
  assertGitObjectId(snapshot.base.sha)
  assertGitObjectId(snapshot.head.sha)
  if (!/^[1-9][0-9]{0,19}$/.test(snapshot.githubPullRequestId)) {
    throw new Error('GitHub pull request ID is invalid.')
  }
  if (
    snapshot.title.length < 1 ||
    snapshot.title.length > 1024 ||
    !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(snapshot.authorLogin) ||
    snapshot.base.ref.length < 1 ||
    snapshot.base.ref.length > 255 ||
    snapshot.head.ref.length < 1 ||
    snapshot.head.ref.length > 255 ||
    !['open', 'closed', 'merged'].includes(snapshot.state) ||
    typeof snapshot.draft !== 'boolean' ||
    !Number.isFinite(Date.parse(snapshot.updatedAt))
  ) {
    throw new Error('GitHub pull request snapshot is invalid.')
  }
}
