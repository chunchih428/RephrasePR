import type {PullRequestWorkspace} from '@/domain/review-stack'

export interface WorkspaceLocator {
  owner: string
  repository: string
  pullRequestNumber: number
  headSha?: string
  stackRevisionId?: string
}

export interface WorkspaceRepository {
  getWorkspace(locator: WorkspaceLocator): Promise<PullRequestWorkspace | null>
}
