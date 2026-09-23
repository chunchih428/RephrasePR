import {fixtureQnnRound, fixtureReviewStackRound} from '@/server/github/fixture/fixture-data'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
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
  const github = getFixtureGitHubRuntime()
  if (!github) return null
  const store = new InMemoryAgentTaskStore(now)
  const service = new AgentTaskService(
    github.authorization,
    new FixtureAgentTaskTargetAdapter(),
    {
      async canActivate(identity) {
        return identity.providerUserId === '1001'
      },
    },
    new FixtureAgentResultValidationAdapter(),
    store,
    now,
  )
  return Object.freeze({service, store})
}

let runtime: ReturnType<typeof createFixtureAgentTaskRuntime> | undefined

export function getFixtureAgentTaskRuntime(environment = process.env) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  const mode = environment.REVIEW_STACK_AGENT_MODE ?? (tier === 'local' ? 'fixture' : 'disabled')
  if (environment.NODE_ENV === 'production' || tier !== 'local' || mode !== 'fixture') return null
  runtime ??= createFixtureAgentTaskRuntime()
  return runtime
}
