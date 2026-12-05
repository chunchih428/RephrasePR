import {fixtureQnnRound, fixtureReviewStackRound} from '@/server/github/fixture/fixture-data'
import {allowsLocalFixtureRuntime} from '@/config/local-fixture-runtime'
import {findDynamicReviewRound} from '@/server/github/fixture/dynamic-round-registry'
import {
  createFixtureGitHubRuntime,
  getFixtureGitHubRuntime,
} from '@/server/github/fixture/fixture-runtime'
import {FixtureAgentResultValidationAdapter} from './fixture-validation'
import {InMemoryAgentTaskStore} from './in-memory-store'
import type {AgentTaskTargetPort} from './ports'
import {AgentTaskService} from './service'

class FixtureAgentTaskTargetAdapter implements AgentTaskTargetPort {
  async findReviewRound(reviewRoundId: string) {
    if (reviewRoundId === fixtureReviewStackRound.id) {
      return {
        repository: {
          owner: fixtureReviewStackRound.repository.owner,
          name: fixtureReviewStackRound.repository.name,
        },
        pullRequestNumber: fixtureReviewStackRound.pullRequestNumber,
        reviewRoundId: fixtureReviewStackRound.id,
        baseSha: fixtureReviewStackRound.baseSha,
        originalHeadSha: fixtureReviewStackRound.originalHeadSha,
      }
    }
    if (reviewRoundId === fixtureQnnRound.id) {
      return {
        repository: {
          owner: fixtureQnnRound.repository.owner,
          name: fixtureQnnRound.repository.name,
        },
        pullRequestNumber: fixtureQnnRound.pullRequestNumber,
        reviewRoundId: fixtureQnnRound.id,
        baseSha: fixtureQnnRound.baseSha,
        originalHeadSha: fixtureQnnRound.originalHeadSha,
      }
    }
    const registered = findDynamicReviewRound(reviewRoundId)
    if (registered) return registered
    const github = getFixtureGitHubRuntime()
    if (github) {
      const roundsMap = (github.reviewRounds as unknown as {rounds?: Map<string, {id: string; pullRequestId: string; baseSha: string; originalHeadSha: string}>})?.rounds
      const pullRequestsMap = (github.reviewRounds as unknown as {pullRequests?: Map<string, {id: string; repository: {owner: string; name: string}; snapshot: {number: number}; roundIds: string[]}>})?.pullRequests
      if (roundsMap && pullRequestsMap) {
        const round = roundsMap.get(reviewRoundId)
        if (round) {
          const pr = pullRequestsMap.get(round.pullRequestId)
          if (pr) {
            return {
              repository: {
                owner: pr.repository.owner,
                name: pr.repository.name,
              },
              pullRequestNumber: pr.snapshot.number,
              reviewRoundId: round.id,
              baseSha: round.baseSha,
              originalHeadSha: round.originalHeadSha,
            }
          }
        }
      }
    }
    return null
  }
}

export function createFixtureAgentTaskRuntime(now: () => Date = () => new Date()) {
  // Local Agent Tasks have their own authorization/runtime boundary. They must
  // remain available when PR discovery uses the database or public-read modes.
  const github = createFixtureGitHubRuntime(now)
  const store = new InMemoryAgentTaskStore(now)
  const targets = new FixtureAgentTaskTargetAdapter()
  const service = new AgentTaskService(
    github.authorization,
    targets,
    {
      async canActivate(identity) {
        return identity.providerUserId === '1001'
      },
    },
    new FixtureAgentResultValidationAdapter(),
    store,
    now,
  )
  return Object.freeze({service, store, targets})
}

const runtimeKey = Symbol.for('review-stack.fixture.agent-task-runtime')
type Runtime = NonNullable<ReturnType<typeof createFixtureAgentTaskRuntime>>
type RuntimeGlobal = typeof globalThis & {[runtimeKey]?: Runtime}

export function getFixtureAgentTaskRuntime(
  environment: Readonly<Record<string, string | undefined>> = process.env,
) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  const mode = environment.REVIEW_STACK_AGENT_MODE ?? (tier === 'local' ? 'fixture' : 'disabled')
  if (!allowsLocalFixtureRuntime(environment) || mode !== 'fixture') return null
  const root = globalThis as RuntimeGlobal
  root[runtimeKey] ??= createFixtureAgentTaskRuntime() ?? undefined
  return root[runtimeKey] ?? null
}
