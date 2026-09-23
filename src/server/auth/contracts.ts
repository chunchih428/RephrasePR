import type {GitHubRepositoryRef, RepositoryLocator} from '@/server/github/types'

export interface GitHubIdentity {
  readonly provider: 'github'
  readonly providerUserId: string
  readonly login: string
}

export interface GitHubIdentityPort {
  resolveBearerToken(token: string): Promise<GitHubIdentity | null>
}

export type RepositoryOperation =
  | 'metadata:read'
  | 'pull_request:read'
  | 'pull_request:import'
  | 'source:read'
  | 'stack:generate'
  | 'stack:activate'
  | 'review:read'
  | 'review:decide'
  | 'classification:override'
  | 'agent-check:run'

export type RepositoryAccessStatus = 'allowed' | 'denied' | 'unknown'

export interface RepositoryAccessDecision {
  readonly status: RepositoryAccessStatus
  readonly checkedAt: string
  readonly repository?: GitHubRepositoryRef
}

export interface RepositoryAuthorizationPort {
  checkRepositoryAccess(
    identity: GitHubIdentity,
    locator: RepositoryLocator,
    operation: RepositoryOperation,
  ): Promise<RepositoryAccessDecision>
  listAccessibleRepositories(identity: GitHubIdentity): Promise<{
    readonly status: 'allowed' | 'unknown'
    readonly checkedAt: string
    readonly repositories: readonly GitHubRepositoryRef[]
  }>
}

export interface AuthorizedRepositoryRequest {
  readonly identity: GitHubIdentity
  readonly repository: GitHubRepositoryRef
}
