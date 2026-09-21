import type {
  GitHubPullRequestSnapshot,
  GitHubRepositoryRef,
  SynchronizePullRequestResult,
} from './types'

export const githubApiProtocolVersion = '1.0' as const

export function repositoryDto(repository: GitHubRepositoryRef) {
  return {
    id: repository.githubRepositoryId,
    owner: repository.owner,
    name: repository.name,
    visibility: repository.visibility,
  }
}

export function pullRequestDto(snapshot: GitHubPullRequestSnapshot) {
  return {
    id: snapshot.githubPullRequestId,
    number: snapshot.number,
    title: snapshot.title,
    authorLogin: snapshot.authorLogin,
    state: snapshot.state,
    draft: snapshot.draft,
    base: {...snapshot.base},
    head: {...snapshot.head},
    updatedAt: snapshot.updatedAt,
  }
}

export function importResultDto(result: SynchronizePullRequestResult) {
  return {
    protocolVersion: githubApiProtocolVersion,
    repository: repositoryDto(result.pullRequest.repository),
    pullRequest: pullRequestDto(result.pullRequest.snapshot),
    reviewRound: {
      id: result.reviewRound.id,
      pullRequestId: result.reviewRound.pullRequestId,
      baseSha: result.reviewRound.baseSha,
      originalHeadSha: result.reviewRound.originalHeadSha,
      createdAt: result.reviewRound.createdAt,
      status:
        result.pullRequest.latestReviewRoundId === result.reviewRound.id
          ? ('current' as const)
          : ('historical' as const),
    },
    roundCreated: result.roundCreated,
  }
}

export type GitHubRepositoryDto = ReturnType<typeof repositoryDto>
export type GitHubPullRequestDto = ReturnType<typeof pullRequestDto>
export type GitHubImportResultDto = ReturnType<typeof importResultDto>
