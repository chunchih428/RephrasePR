import {FixtureGitHubIdentityAdapter, FixtureRepositoryAuthorizationAdapter} from '@/server/auth/fixture-auth'
import {allowsLocalFixtureRuntime} from '@/config/local-fixture-runtime'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {GitHubImportService} from '../import-service'
import {GitHubWebhookIngestionService} from '../webhook-ingestion-service'
import {GitHubWebhookSyncService} from '../webhook-sync-service'
import {
  fixtureIdentityEntries,
  fixturePullRequestSequences,
  fixtureRepositoryGrants,
} from './fixture-data'
import {FixtureGitHubReadAdapter} from './fixture-github-reader'
import {InMemoryReviewRoundStore} from './in-memory-review-round-store'
import {InMemoryWebhookDeliveryStore} from './in-memory-webhook-delivery-store'

export function createFixtureGitHubRuntime(now: () => Date = () => new Date()) {
  const identity = new FixtureGitHubIdentityAdapter(fixtureIdentityEntries)
  const repositoryAuthorization = new FixtureRepositoryAuthorizationAdapter(
    fixtureRepositoryGrants,
    now,
  )
  const authorization = new RepositoryAuthorizationService(
    identity,
    repositoryAuthorization,
    now,
  )
  const github = new FixtureGitHubReadAdapter(fixturePullRequestSequences)
  const reviewRounds = new InMemoryReviewRoundStore(now)
  const deliveries = new InMemoryWebhookDeliveryStore()

  return Object.freeze({
    authorization,
    imports: new GitHubImportService(authorization, github, reviewRounds),
    webhookIngestion: new GitHubWebhookIngestionService(deliveries, now),
    webhookSync: new GitHubWebhookSyncService(deliveries, github, reviewRounds, now),
    deliveries,
    reviewRounds,
  })
}

let runtime: ReturnType<typeof createFixtureGitHubRuntime> | undefined

export function getFixtureGitHubRuntime(environment = process.env) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  const mode = environment.REVIEW_STACK_GITHUB_MODE ?? (tier === 'local' ? 'fixture' : 'disabled')
  if (!allowsLocalFixtureRuntime(environment) || mode !== 'fixture') return null
  runtime ??= createFixtureGitHubRuntime()
  return runtime
}
