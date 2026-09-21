import type {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {GitHubBoundaryError} from './errors'
import type {GitHubReadPort, ReviewRoundPersistencePort} from './ports'
import {
  assertPullRequestNumber,
  assertPullRequestSnapshot,
  assertRepositoryLocator,
  type RepositoryLocator,
} from './types'

export class GitHubImportService {
  constructor(
    private readonly authorization: RepositoryAuthorizationService,
    private readonly github: GitHubReadPort,
    private readonly reviewRounds: ReviewRoundPersistencePort,
  ) {}

  async listRepositories(authorizationHeader: string | null) {
    return this.authorization.listAccessibleRepositories(authorizationHeader)
  }

  async listPullRequests(authorizationHeader: string | null, locator: RepositoryLocator) {
    assertRepositoryLocator(locator)
    const access = await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      locator,
      'pull_request:read',
    )
    const pullRequests = await this.github.listPullRequests(access.repository)
    await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      locator,
      'pull_request:read',
    )
    return pullRequests
  }

  async importPullRequest(
    authorizationHeader: string | null,
    input: RepositoryLocator & {pullRequestNumber: number},
  ) {
    assertRepositoryLocator(input)
    assertPullRequestNumber(input.pullRequestNumber)
    const access = await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      input,
      'pull_request:import',
    )
    const snapshot = await this.github.getPullRequest(access.repository, input.pullRequestNumber)
    if (!snapshot) {
      throw new GitHubBoundaryError(
        'PULL_REQUEST_NOT_FOUND',
        'The pull request was not found in the authorized repository.',
      )
    }
    validateSnapshot(snapshot, input.pullRequestNumber)

    // Access can be revoked while GitHub is being read. Re-check immediately before
    // persistence and before returning any private metadata to the caller.
    const currentAccess = await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      input,
      'pull_request:import',
    )
    if (currentAccess.repository.githubRepositoryId !== access.repository.githubRepositoryId) {
      throw new GitHubBoundaryError(
        'REPOSITORY_ACCESS_DENIED',
        'Current access to this repository could not be established.',
      )
    }

    return this.reviewRounds.synchronizePullRequest(currentAccess.repository, snapshot)
  }
}

function validateSnapshot(snapshot: Awaited<ReturnType<GitHubReadPort['getPullRequest']>>, expected: number) {
  if (!snapshot || snapshot.number !== expected) {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub returned an inconsistent pull request.')
  }
  try {
    assertPullRequestSnapshot(snapshot)
  } catch {
    throw new GitHubBoundaryError('GITHUB_UNAVAILABLE', 'GitHub returned an invalid ref snapshot.')
  }
}
