import {GitHubBoundaryError} from './errors'
import {assertRepositoryLocator, type GitHubPullRequestSnapshot} from './types'

interface PublicGitHubPullRequest {
  id?: number
  number?: number
  title?: string
  state?: string
  merged_at?: string | null
  draft?: boolean
  updated_at?: string
  user?: {login?: string; avatar_url?: string}
  base?: {ref?: string; sha?: string}
  head?: {ref?: string; sha?: string}
}

export interface DiscoveredPullRequest extends GitHubPullRequestSnapshot {
  readonly authorAvatarUrl: string
}

export interface PublicPullRequestState {
  readonly number: number
  readonly state: GitHubPullRequestSnapshot['state']
  readonly updatedAt: string
}

const shaPattern = /^[a-f0-9]{40}$/
const maxStateLookups = 50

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

function parsePullRequestState(
  value: PublicGitHubPullRequest,
  expectedNumber: number,
): PublicPullRequestState | null {
  if (
    value.number !== expectedNumber ||
    (value.state !== 'open' && value.state !== 'closed') ||
    (value.merged_at !== undefined && value.merged_at !== null &&
      !Number.isFinite(Date.parse(value.merged_at))) ||
    typeof value.updated_at !== 'string' ||
    !Number.isFinite(Date.parse(value.updated_at))
  ) return null

  return {
    number: expectedNumber,
    state: value.merged_at ? 'merged' : value.state,
    updatedAt: value.updated_at,
  }
}

/**
 * Read the current state for exact PR numbers in a public mirror target.
 * Missing PRs are omitted; malformed or unavailable upstream responses never
 * overwrite a locally stored state.
 */
export async function getPublicPullRequestStates(
  owner: string,
  repository: string,
  pullRequestNumbers: readonly number[],
  fetchImpl: typeof fetch = fetch,
): Promise<readonly PublicPullRequestState[]> {
  try {
    assertRepositoryLocator({owner, name: repository})
  } catch {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'Repository owner or name is invalid.')
  }

  const numbers = [...new Set(pullRequestNumbers)]
  if (
    numbers.length === 0 ||
    numbers.length > maxStateLookups ||
    numbers.some((number) => !Number.isSafeInteger(number) || number < 1)
  ) {
    throw new GitHubBoundaryError(
      'INVALID_REQUEST',
      `Provide between 1 and ${maxStateLookups} valid pull request numbers.`,
    )
  }

  const results = await Promise.all(numbers.map(async (number) => {
    let response: Response
    try {
      response = await fetchImpl(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls/${number}`,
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
      return {kind: 'unavailable'} as const
    }

    if (response.status === 403 || response.status === 429) {
      throw new GitHubBoundaryError('GITHUB_RATE_LIMITED', 'GitHub rate limited this read-only check.')
    }
    if (response.status === 404) return {kind: 'missing'} as const
    if (!response.ok) return {kind: 'unavailable'} as const

    try {
      const state = parsePullRequestState(
        await response.json() as PublicGitHubPullRequest,
        number,
      )
      return state ? {kind: 'state', state} as const : {kind: 'unavailable'} as const
    } catch {
      return {kind: 'unavailable'} as const
    }
  }))

  const states = results.flatMap((result) => result.kind === 'state' ? [result.state] : [])
  if (states.length === 0 && results.every((result) => result.kind === 'unavailable')) {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub could not return pull request states.')
  }
  return states
}
