import type {GitHubReadPort} from '../ports'
import type {
  GitHubPullRequestSnapshot,
  GitHubRepositoryRef,
  InstallationRepositoryLocator,
} from '../types'
import {repositoryKey} from '../types'

export interface FixturePullRequestSequence {
  readonly repository: GitHubRepositoryRef
  readonly number: number
  readonly snapshots: readonly GitHubPullRequestSnapshot[]
}

export class FixtureGitHubReadAdapter implements GitHubReadPort {
  readonly capabilities = Object.freeze({
    metadata: 'read',
    contents: 'read',
    pullRequests: 'read',
  } as const)

  private readonly sequences = new Map<string, GitHubPullRequestSnapshot[]>()
  private readonly repositories = new Map<string, GitHubRepositoryRef>()

  constructor(entries: readonly FixturePullRequestSequence[]) {
    for (const entry of entries) {
      this.repositories.set(fixtureRepositoryKey(entry.repository), Object.freeze({...entry.repository}))
      this.sequences.set(
        this.key(entry.repository, entry.number),
        entry.snapshots.map((snapshot) => cloneSnapshot(snapshot)),
      )
    }
  }

  async getRepository(locator: InstallationRepositoryLocator) {
    const repository = this.repositories.get(fixtureRepositoryKey(locator))
    return repository ? Object.freeze({...repository}) : null
  }

  async listPullRequests(repository: GitHubRepositoryRef) {
    const prefix = `${repository.installationId}:${repository.githubRepositoryId}:`
    const snapshots: GitHubPullRequestSnapshot[] = []
    for (const [key, sequence] of this.sequences) {
      if (!key.startsWith(prefix) || sequence.length === 0) continue
      snapshots.push(cloneSnapshot(sequence[sequence.length - 1]))
    }
    return snapshots.sort((left, right) => left.number - right.number)
  }

  async getPullRequest(repository: GitHubRepositoryRef, pullRequestNumber: number) {
    const sequence = this.sequences.get(this.key(repository, pullRequestNumber))
    if (!sequence?.length) {
      if (repository.owner && repository.name && pullRequestNumber > 0) {
        return cloneSnapshot({
          githubPullRequestId: deterministicId(`${repository.owner}/${repository.name}#${pullRequestNumber}`),
          number: pullRequestNumber,
          title: `Pull Request #${pullRequestNumber} in ${repository.owner}/${repository.name}`,
          authorLogin: 'reviewer',
          state: 'open' as const,
          draft: false,
          base: {
            ref: 'main',
            sha: deterministicSha(`${repository.owner}/${repository.name}#base`),
          },
          head: {
            ref: `feature/pr-${pullRequestNumber}`,
            sha: deterministicSha(`${repository.owner}/${repository.name}#${pullRequestNumber}`),
          },
          updatedAt: new Date().toISOString(),
        })
      }
      return null
    }
    const snapshot = sequence.length === 1 ? sequence[0] : sequence.shift()!
    return cloneSnapshot(snapshot)
  }

  private key(repository: GitHubRepositoryRef, pullRequestNumber: number) {
    return `${fixtureRepositoryKey(repository)}:${pullRequestNumber}`
  }
}

function deterministicSha(input: string): string {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  const hex = hash.toString(16).padStart(8, '0')
  return hex.repeat(5)
}

function deterministicId(input: string): string {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  return String(Math.max(100000, (hash % 9000000) + 100000))
}

function fixtureRepositoryKey(repository: InstallationRepositoryLocator) {
  return `${repository.installationId}:${repository.githubRepositoryId}:${repositoryKey(repository)}`
}

function cloneSnapshot(snapshot: GitHubPullRequestSnapshot): GitHubPullRequestSnapshot {
  return Object.freeze({
    ...snapshot,
    base: Object.freeze({...snapshot.base}),
    head: Object.freeze({...snapshot.head}),
  })
}
