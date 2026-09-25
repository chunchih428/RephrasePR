import {GitHubBoundaryError} from './errors'
import {assertRepositoryLocator, type GitHubPullRequestSnapshot} from './types'

interface PublicGitHubPullRequest {
  id?: number
  number?: number
  title?: string
  state?: string
  draft?: boolean
  updated_at?: string
  user?: {login?: string; avatar_url?: string}
  base?: {ref?: string; sha?: string}
  head?: {ref?: string; sha?: string}
}

export interface DiscoveredPullRequest extends GitHubPullRequestSnapshot {
  readonly authorAvatarUrl: string
}

const shaPattern = /^[a-f0-9]{40}$/

function parsePullRequest(value: PublicGitHubPullRequest): DiscoveredPullRequest | null {
  if (
    !Number.isSafeInteger(value.id) ||
    !Number.isSafeInteger(value.number) ||
    Number(value.number) < 1 ||
    typeof value.title !== 'string' ||
    value.title.length < 1 ||
    value.title.length > 1024 ||
    typeof value.user?.login !== 'string' ||
    typeof value.user.avatar_url !== 'string' ||
    typeof value.base?.ref !== 'string' ||
    typeof value.head?.ref !== 'string' ||
    typeof value.base.sha !== 'string' ||
    !shaPattern.test(value.base.sha) ||
    typeof value.head.sha !== 'string' ||
    !shaPattern.test(value.head.sha) ||
    typeof value.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(value.updated_at)) ||
    value.state !== 'open'
  ) return null

  return {
    githubPullRequestId: String(value.id),
    number: Number(value.number),
    title: value.title,
    authorLogin: value.user.login,
    authorAvatarUrl: value.user.avatar_url,
    state: 'open',
    draft: value.draft === true,
    base: {ref: value.base.ref, sha: value.base.sha},
    head: {ref: value.head.ref, sha: value.head.sha},
    updatedAt: value.updated_at,
  }
}

export async function discoverPublicPullRequests(
  owner: string,
  repository: string,
  fetchImpl: typeof fetch = fetch,
): Promise<readonly DiscoveredPullRequest[]> {
  try {
    assertRepositoryLocator({owner, name: repository})
  } catch {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'Repository owner or name is invalid.')
  }

  let response: Response
  try {
    response = await fetchImpl(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls?state=open&sort=updated&direction=desc&per_page=100`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'RephrasePR-App',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: AbortSignal.timeout(8_000),
      },
    )
  } catch {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub could not be reached. Try again later.')
  }

  if (response.status === 403 || response.status === 429) {
    throw new GitHubBoundaryError('GITHUB_RATE_LIMITED', 'GitHub rate limited this read-only check.')
  }
  if (!response.ok) {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub could not return pull requests for this public repository.')
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub returned an invalid response.')
  }
  if (!Array.isArray(payload)) {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub returned an invalid pull request list.')
  }

  return payload.map((entry) => parsePullRequest(entry as PublicGitHubPullRequest)).filter(
    (entry): entry is DiscoveredPullRequest => entry !== null,
  )
}
