import type {
  GitHubPullRequestSnapshot,
  GitHubRepositoryRef,
  InstallationRepositoryLocator,
  PullRequestRecord,
  ReviewRoundRecord,
  SynchronizePullRequestResult,
} from './types'

export interface GitHubReadCapabilities {
  readonly metadata: 'read'
  readonly contents: 'read'
  readonly pullRequests: 'read'
}

export interface GitHubReadPort {
  readonly capabilities: GitHubReadCapabilities
  getRepository(locator: InstallationRepositoryLocator): Promise<GitHubRepositoryRef | null>
  listPullRequests(repository: GitHubRepositoryRef): Promise<readonly GitHubPullRequestSnapshot[]>
  getPullRequest(
    repository: GitHubRepositoryRef,
    pullRequestNumber: number,
  ): Promise<GitHubPullRequestSnapshot | null>
}

export interface ReviewRoundPersistencePort {
  synchronizePullRequest(
    repository: GitHubRepositoryRef,
    snapshot: GitHubPullRequestSnapshot,
  ): Promise<SynchronizePullRequestResult>
  getPullRequest(
    repository: GitHubRepositoryRef,
    pullRequestNumber: number,
  ): Promise<PullRequestRecord | null>
  listReviewRounds(pullRequestId: string): Promise<readonly ReviewRoundRecord[]>
}

export type WebhookDeliveryState = 'pending' | 'processing' | 'completed' | 'failed' | 'ignored'

export interface WebhookSyncTarget {
  readonly repository: InstallationRepositoryLocator
  readonly pullRequestNumber: number
}

export interface WebhookDeliveryInput {
  readonly deliveryId: string
  readonly eventName: string
  readonly action?: string
  readonly payloadSha256: string
  readonly receivedAt: string
  readonly syncTarget?: WebhookSyncTarget
}

export interface WebhookDeliveryRecord extends WebhookDeliveryInput {
  readonly state: WebhookDeliveryState
  readonly attempts: number
  readonly reviewRoundId?: string
  readonly processedAt?: string
  readonly failureCode?: string
}

export interface WebhookDeliveryPersistencePort {
  createIfAbsent(
    input: WebhookDeliveryInput,
  ): Promise<{delivery: WebhookDeliveryRecord; created: boolean}>
  claim(deliveryId: string): Promise<WebhookDeliveryRecord | null>
  complete(deliveryId: string, reviewRoundId: string, processedAt: string): Promise<void>
  ignore(deliveryId: string, processedAt: string): Promise<void>
  fail(deliveryId: string, failureCode: string, processedAt: string): Promise<void>
  get(deliveryId: string): Promise<WebhookDeliveryRecord | null>
}
