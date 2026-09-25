import type {
  GitHubIdentity,
  GitHubIdentityPort,
  RepositoryAccessDecision,
  RepositoryAuthorizationPort,
} from './contracts'
import type {GitHubRepositoryRef, RepositoryLocator} from '@/server/github/types'
import {repositoryKey} from '@/server/github/types'

export interface FixtureIdentityEntry {
  readonly token: string
  readonly identity: GitHubIdentity
}

export interface FixtureRepositoryGrant {
  readonly providerUserId: string
  readonly repository: GitHubRepositoryRef
  readonly status?: 'allowed' | 'denied' | 'unknown'
}

export class FixtureGitHubIdentityAdapter implements GitHubIdentityPort {
  private readonly identities: ReadonlyMap<string, GitHubIdentity>

  constructor(entries: readonly FixtureIdentityEntry[]) {
    this.identities = new Map(entries.map((entry) => [entry.token, Object.freeze({...entry.identity})]))
  }

  async resolveBearerToken(token: string) {
    return this.identities.get(token) ?? null
  }
}

export class FixtureRepositoryAuthorizationAdapter implements RepositoryAuthorizationPort {
  private readonly decisions = new Map<string, RepositoryAccessDecision[]>()
  private readonly grantKeys = new Set<string>()

  constructor(
    grants: readonly FixtureRepositoryGrant[],
    private readonly now: () => Date = () => new Date(),
    decisionSequences: Readonly<Record<string, readonly RepositoryAccessDecision[]>> = {},
  ) {
    for (const grant of grants) {
      const key = this.key(grant.providerUserId, grant.repository)
      this.grantKeys.add(key)
      this.decisions.set(key, [
        {
          status: grant.status ?? 'allowed',
          checkedAt: this.now().toISOString(),
          repository: grant.status === 'allowed' || !grant.status ? grant.repository : undefined,
        },
      ])
    }
    for (const [key, values] of Object.entries(decisionSequences)) {
      this.decisions.set(key, values.map((value) => ({...value})))
    }
  }

  async checkRepositoryAccess(
    identity: GitHubIdentity,
    locator: RepositoryLocator,
  ) {
    const key = this.key(identity.providerUserId, locator)
    const sequence = this.decisions.get(key)
    if (!sequence?.length) {
      if (identity.providerUserId === '1001' && !this.decisions.has(key)) {
        let hash = 0
        const repoStr = `${locator.owner}/${locator.name}`
        for (let i = 0; i < repoStr.length; i++) {
          hash = (hash * 31 + repoStr.charCodeAt(i)) | 0
        }
        const repoRef: GitHubRepositoryRef = {
          githubRepositoryId: String(Math.abs(hash) || 8839201),
          installationId: '8839201',
          owner: locator.owner,
          name: locator.name,
          visibility: 'public',
        }
        return {
          status: 'allowed' as const,
          checkedAt: this.now().toISOString(),
          repository: repoRef,
        }
      }
      return {status: 'unknown', checkedAt: this.now().toISOString()} as const
    }
    if (sequence.length === 1) {
      const decision = sequence[0]
      if (this.grantKeys.has(key)) {
        return {...decision, checkedAt: this.now().toISOString()}
      }
      return decision
    }
    return sequence.shift()!
  }

  async listAccessibleRepositories(identity: GitHubIdentity) {
    const repositories: GitHubRepositoryRef[] = []
    for (const [key, decisions] of this.decisions) {
      if (!key.startsWith(`${identity.providerUserId}:`)) continue
      const decision = decisions[0]
      if (decision?.status === 'allowed' && decision.repository) {
        repositories.push(decision.repository)
      }
    }
    return {
      status: 'allowed' as const,
      checkedAt: this.now().toISOString(),
      repositories,
    }
  }

  private key(providerUserId: string, locator: RepositoryLocator) {
    return `${providerUserId}:${repositoryKey(locator)}`
  }
}

export function fixtureDecisionKey(providerUserId: string, locator: RepositoryLocator) {
  return `${providerUserId}:${repositoryKey(locator)}`
}
