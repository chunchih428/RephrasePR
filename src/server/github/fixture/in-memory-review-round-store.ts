import {createHash} from 'node:crypto'

import {GitHubBoundaryError} from '../errors'
import type {ReviewRoundPersistencePort} from '../ports'
import type {
  GitHubPullRequestSnapshot,
  GitHubRepositoryRef,
  PullRequestRecord,
  ReviewRoundRecord,
} from '../types'
import {assertPullRequestSnapshot} from '../types'

interface MutablePullRequest {
  id: string
  repository: GitHubRepositoryRef
  snapshot: GitHubPullRequestSnapshot
  latestReviewRoundId: string
  roundIds: string[]
}

export class InMemoryReviewRoundStore implements ReviewRoundPersistencePort {
  private readonly pullRequests = new Map<string, MutablePullRequest>()
  private readonly rounds = new Map<string, ReviewRoundRecord>()

  constructor(private readonly now: () => Date = () => new Date()) {}

  async synchronizePullRequest(
    repository: GitHubRepositoryRef,
    snapshot: GitHubPullRequestSnapshot,
  ) {
    const incomingUpdatedAt = Date.parse(snapshot.updatedAt)
    try {
      assertPullRequestSnapshot(snapshot)
    } catch {
      throw new GitHubBoundaryError('INVALID_REQUEST', 'The pull request snapshot is invalid.')
    }
    if (!Number.isFinite(incomingUpdatedAt)) {
      throw new GitHubBoundaryError('INVALID_REQUEST', 'GitHub returned an invalid update timestamp.')
    }

    const pullRequestId = stableId('pr', repository.githubRepositoryId, String(snapshot.number))
    const roundId = stableId('round', pullRequestId, snapshot.base.sha, snapshot.head.sha)
    const existing = this.pullRequests.get(pullRequestId)
    const currentUpdatedAt = existing ? Date.parse(existing.snapshot.updatedAt) : undefined
    if (
      existing &&
      incomingUpdatedAt === currentUpdatedAt &&
      (snapshot.base.sha !== existing.snapshot.base.sha || snapshot.head.sha !== existing.snapshot.head.sha)
    ) {
      throw new GitHubBoundaryError(
        'SNAPSHOT_CONFLICT',
        'GitHub returned conflicting ref snapshots for the same update time.',
      )
    }

    let round = this.rounds.get(roundId)
    const roundCreated = !round
    if (!round) {
      round = Object.freeze({
        id: roundId,
        pullRequestId,
        baseSha: snapshot.base.sha,
        originalHeadSha: snapshot.head.sha,
        createdAt: this.now().toISOString(),
      })
      this.rounds.set(roundId, round)
    }

    if (!existing) {
      this.pullRequests.set(pullRequestId, {
        id: pullRequestId,
        repository: cloneRepository(repository),
        snapshot: cloneSnapshot(snapshot),
        latestReviewRoundId: roundId,
        roundIds: [roundId],
      })
    } else {
      if (!existing.roundIds.includes(roundId)) existing.roundIds.push(roundId)
      if (incomingUpdatedAt >= currentUpdatedAt!) {
        existing.snapshot = cloneSnapshot(snapshot)
        existing.latestReviewRoundId = roundId
      }
    }

    return {
      pullRequest: clonePullRequest(this.pullRequests.get(pullRequestId)!),
      reviewRound: cloneRound(round),
      roundCreated,
    }
  }

  async getPullRequest(repository: GitHubRepositoryRef, pullRequestNumber: number) {
    const id = stableId('pr', repository.githubRepositoryId, String(pullRequestNumber))
    const pullRequest = this.pullRequests.get(id)
    return pullRequest ? clonePullRequest(pullRequest) : null
  }

  async listReviewRounds(pullRequestId: string) {
    const pullRequest = this.pullRequests.get(pullRequestId)
    if (!pullRequest) return []
    return pullRequest.roundIds.map((roundId) => cloneRound(this.rounds.get(roundId)!))
  }
}

function stableId(prefix: string, ...parts: string[]) {
  const digest = createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 24)
  return `${prefix}_${digest}`
}

function cloneRepository(repository: GitHubRepositoryRef): GitHubRepositoryRef {
  return Object.freeze({...repository})
}

function cloneSnapshot(snapshot: GitHubPullRequestSnapshot): GitHubPullRequestSnapshot {
  return Object.freeze({
    ...snapshot,
    base: Object.freeze({...snapshot.base}),
    head: Object.freeze({...snapshot.head}),
  })
}

function cloneRound(round: ReviewRoundRecord): ReviewRoundRecord {
  return Object.freeze({...round})
}

function clonePullRequest(pullRequest: MutablePullRequest): PullRequestRecord {
  return Object.freeze({
    id: pullRequest.id,
    repository: cloneRepository(pullRequest.repository),
    snapshot: cloneSnapshot(pullRequest.snapshot),
    latestReviewRoundId: pullRequest.latestReviewRoundId,
  })
}
