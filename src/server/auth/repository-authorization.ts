import {GitHubBoundaryError} from '@/server/github/errors'
import type {RepositoryLocator} from '@/server/github/types'
import type {
  AuthorizedRepositoryRequest,
  GitHubIdentity,
  GitHubIdentityPort,
  RepositoryAuthorizationPort,
  RepositoryOperation,
} from './contracts'

const DEFAULT_MAX_DECISION_AGE_MS = 30_000

export class RepositoryAuthorizationService {
  constructor(
    private readonly identityPort: GitHubIdentityPort,
    private readonly authorizationPort: RepositoryAuthorizationPort,
    private readonly now: () => Date = () => new Date(),
    private readonly maxDecisionAgeMs = DEFAULT_MAX_DECISION_AGE_MS,
  ) {}

  async requireIdentity(authorizationHeader: string | null): Promise<GitHubIdentity> {
    const match = /^Bearer ([A-Za-z0-9._~-]{1,512})$/.exec(authorizationHeader ?? '')
    if (!match) {
      throw new GitHubBoundaryError(
        'AUTHENTICATION_REQUIRED',
        'A current authenticated session is required.',
      )
    }

    const identity = await this.identityPort.resolveBearerToken(match[1])
    if (!identity) {
      throw new GitHubBoundaryError(
        'AUTHENTICATION_REQUIRED',
        'A current authenticated session is required.',
      )
    }
    return identity
  }

  async listAccessibleRepositories(authorizationHeader: string | null) {
    const identity = await this.requireIdentity(authorizationHeader)
    const result = await this.authorizationPort.listAccessibleRepositories(identity)
    if (result.status !== 'allowed' || !this.isFresh(result.checkedAt)) {
      throw new GitHubBoundaryError(
        'REPOSITORY_ACCESS_DENIED',
        'Current repository access could not be established.',
      )
    }
    return result.repositories
  }

  async requireRepositoryAccess(
    authorizationHeader: string | null,
    locator: RepositoryLocator,
    operation: RepositoryOperation,
  ): Promise<AuthorizedRepositoryRequest> {
    const identity = await this.requireIdentity(authorizationHeader)
    const decision = await this.authorizationPort.checkRepositoryAccess(
      identity,
      locator,
      operation,
    )
    if (decision.status !== 'allowed' || !decision.repository || !this.isFresh(decision.checkedAt)) {
      throw new GitHubBoundaryError(
        'REPOSITORY_ACCESS_DENIED',
        'Current access to this repository could not be established.',
      )
    }

    return {identity, repository: decision.repository}
  }

  private isFresh(checkedAtValue: string) {
    const checkedAt = Date.parse(checkedAtValue)
    const age = this.now().getTime() - checkedAt
    return Number.isFinite(checkedAt) && age >= 0 && age <= this.maxDecisionAgeMs
  }
}
