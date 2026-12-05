import {fixtureWorkspace} from '@/fixtures/workspace'
import {allowsLocalFixtureRuntime} from '@/config/local-fixture-runtime'
import {qnnWorkspace} from '@/fixtures/qnn-workspace'
import {
  fixtureQnnRound,
  fixtureReviewStackRound,
} from '@/server/github/fixture/fixture-data'
import {createFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {InMemoryReviewRoutingStore} from './in-memory-store'
import {ReviewRoutingService} from './service'
import type {ReviewRoutingTarget, ReviewRoutingTargetPort} from './types'

class FixtureReviewRoutingTargetAdapter implements ReviewRoutingTargetPort {
  async findCommit(reframedCommitId: string): Promise<ReviewRoutingTarget | null> {
    const fixture = [
      {workspace: fixtureWorkspace, round: fixtureReviewStackRound},
      {workspace: qnnWorkspace, round: fixtureQnnRound},
    ].find(({workspace}) => workspace.activeStack.commits.some((item) => item.id === reframedCommitId))
    const commit = fixture?.workspace.activeStack.commits.find((item) => item.id === reframedCommitId)
    if (!fixture || !commit) return null
    return {
      repository: fixture.round.repository,
      pullRequestNumber: fixture.round.pullRequestNumber,
      reviewRoundId: fixture.round.id,
      baseSha: fixture.round.baseSha,
      originalHeadSha: fixture.round.originalHeadSha,
      isCurrentRound: true,
      stackRevisionId: fixture.workspace.activeStack.id,
      stackIsActive: fixture.workspace.activeStack.lifecycle === 'active',
      stackIsVerified: fixture.workspace.activeStack.verifiedTree,
      reframedCommitId: commit.id,
      originalLevel: commit.level,
    }
  }
}

export function createFixtureReviewRoutingRuntime(now: () => Date = () => new Date()) {
  // Local review actions keep their own authorization boundary so that durable
  // Review Stack persistence still works when PR discovery uses database mode.
  const github = createFixtureGitHubRuntime(now)
  const store = new InMemoryReviewRoutingStore(now)
  const targets = new FixtureReviewRoutingTargetAdapter()
  const service = new ReviewRoutingService(
    github.authorization,
    targets,
    {
      async canSeniorReview(identity) {
        return identity.providerUserId === '1001'
      },
    },
    store,
  )
  return Object.freeze({authorization: github.authorization, service, store, targets})
}

let runtime: ReturnType<typeof createFixtureReviewRoutingRuntime> | undefined

export function getFixtureReviewRoutingRuntime(environment = process.env) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  const mode = environment.REVIEW_STACK_REVIEW_MODE ?? (tier === 'local' ? 'fixture' : 'disabled')
  if (!allowsLocalFixtureRuntime(environment) || mode !== 'fixture') return null
  runtime ??= createFixtureReviewRoutingRuntime()
  return runtime
}
