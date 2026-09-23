import {fixtureWorkspace} from '@/fixtures/workspace'
import {fixtureReviewStackRound} from '@/server/github/fixture/fixture-data'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {InMemoryReviewRoutingStore} from './in-memory-store'
import {ReviewRoutingService} from './service'
import type {ReviewRoutingTarget, ReviewRoutingTargetPort} from './types'

class FixtureReviewRoutingTargetAdapter implements ReviewRoutingTargetPort {
  async findCommit(reframedCommitId: string): Promise<ReviewRoutingTarget | null> {
    const commit = fixtureWorkspace.activeStack.commits.find((item) => item.id === reframedCommitId)
    if (!commit) return null
    return {
      repository: fixtureReviewStackRound.repository,
      pullRequestNumber: fixtureReviewStackRound.pullRequestNumber,
      reviewRoundId: fixtureReviewStackRound.id,
      baseSha: fixtureReviewStackRound.baseSha,
      originalHeadSha: fixtureReviewStackRound.originalHeadSha,
      isCurrentRound: true,
      stackRevisionId: fixtureWorkspace.activeStack.id,
      stackIsActive: fixtureWorkspace.activeStack.lifecycle === 'active',
      stackIsVerified: fixtureWorkspace.activeStack.verifiedTree,
      reframedCommitId: commit.id,
      originalLevel: commit.level,
    }
  }
}

export function createFixtureReviewRoutingRuntime(now: () => Date = () => new Date()) {
  const github = getFixtureGitHubRuntime()
  if (!github) return null
  const store = new InMemoryReviewRoutingStore(now)
  const service = new ReviewRoutingService(
    github.authorization,
    new FixtureReviewRoutingTargetAdapter(),
    {
      async canSeniorReview(identity) {
        return identity.providerUserId === '1001'
      },
    },
    store,
  )
  return Object.freeze({service, store})
}

let runtime: ReturnType<typeof createFixtureReviewRoutingRuntime> | undefined

export function getFixtureReviewRoutingRuntime(environment = process.env) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  const mode = environment.REVIEW_STACK_REVIEW_MODE ?? (tier === 'local' ? 'fixture' : 'disabled')
  if (environment.NODE_ENV === 'production' || tier !== 'local' || mode !== 'fixture') return null
  runtime ??= createFixtureReviewRoutingRuntime()
  return runtime
}
