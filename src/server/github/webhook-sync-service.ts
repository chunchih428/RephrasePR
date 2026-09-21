import {GitHubBoundaryError} from './errors'
import type {
  GitHubReadPort,
  ReviewRoundPersistencePort,
  WebhookDeliveryPersistencePort,
} from './ports'

export class GitHubWebhookSyncService {
  constructor(
    private readonly deliveries: WebhookDeliveryPersistencePort,
    private readonly github: GitHubReadPort,
    private readonly reviewRounds: ReviewRoundPersistencePort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async process(deliveryId: string) {
    const delivery = await this.deliveries.claim(deliveryId)
    if (!delivery) return {processed: false as const}
    if (!delivery.syncTarget) {
      await this.deliveries.ignore(deliveryId, this.now().toISOString())
      return {processed: false as const}
    }

    try {
      const repository = await this.github.getRepository(delivery.syncTarget.repository)
      if (!repository) {
        throw new GitHubBoundaryError(
          'REPOSITORY_ACCESS_DENIED',
          'The repository is unavailable to this installation.',
        )
      }
      const snapshot = await this.github.getPullRequest(
        repository,
        delivery.syncTarget.pullRequestNumber,
      )
      if (!snapshot) {
        throw new GitHubBoundaryError(
          'PULL_REQUEST_NOT_FOUND',
          'The pull request is unavailable to this installation.',
        )
      }
      const result = await this.reviewRounds.synchronizePullRequest(
        repository,
        snapshot,
      )
      await this.deliveries.complete(
        deliveryId,
        result.reviewRound.id,
        this.now().toISOString(),
      )
      return {processed: true as const, result}
    } catch (error) {
      const failureCode =
        error instanceof GitHubBoundaryError ? error.code : 'GITHUB_UNAVAILABLE'
      await this.deliveries.fail(deliveryId, failureCode, this.now().toISOString())
      throw error
    }
  }
}
