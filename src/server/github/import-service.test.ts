import {describe, expect, it} from 'vitest'

import {
  FixtureGitHubIdentityAdapter,
  FixtureRepositoryAuthorizationAdapter,
  fixtureDecisionKey,
} from '@/server/auth/fixture-auth'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {FixtureGitHubReadAdapter} from './fixture/fixture-github-reader'
import {
  fixturePullRequest,
  fixtureRepository,
} from './fixture/fixture-data'
import {InMemoryReviewRoundStore} from './fixture/in-memory-review-round-store'
import {GitHubImportService} from './import-service'

const identity = {provider: 'github' as const, providerUserId: '1001', login: 'reviewer'}
const token = 'test-session'
const clockValues = [
  '2026-09-21T05:00:00.000Z',
  '2026-09-21T05:00:01.000Z',
  '2026-09-21T05:00:02.000Z',
]

function buildService(
  snapshots = [fixturePullRequest],
  decisions?: readonly ('allowed' | 'denied' | 'unknown')[],
) {
  let clockIndex = 0
  const now = () => new Date(clockValues[Math.min(clockIndex++, clockValues.length - 1)])
  const identityPort = new FixtureGitHubIdentityAdapter([{token, identity}])
  const decisionValues = (decisions ?? ['allowed']).map((status) => ({
    status,
    checkedAt: '2026-09-21T05:00:02.000Z',
    repository: status === 'allowed' ? fixtureRepository : undefined,
  }))
  const authorizationPort = new FixtureRepositoryAuthorizationAdapter([], now, {
    [fixtureDecisionKey(identity.providerUserId, fixtureRepository)]: decisionValues,
  })
  const authorization = new RepositoryAuthorizationService(
    identityPort,
    authorizationPort,
    () => new Date('2026-09-21T05:00:02.000Z'),
  )
  const github = new FixtureGitHubReadAdapter([
    {repository: fixtureRepository, number: fixturePullRequest.number, snapshots},
  ])
  const rounds = new InMemoryReviewRoundStore(now)
  return {service: new GitHubImportService(authorization, github, rounds), rounds, github}
}

describe('GitHubImportService', () => {
  it('creates one round for concurrent duplicate imports', async () => {
    const {service, rounds} = buildService()

    const results = await Promise.all(
      Array.from({length: 8}, () =>
        service.importPullRequest(`Bearer ${token}`, {
          owner: fixtureRepository.owner,
          name: fixtureRepository.name,
          pullRequestNumber: fixturePullRequest.number,
        }),
      ),
    )

    expect(new Set(results.map((result) => result.reviewRound.id))).toHaveLength(1)
    expect(results.filter((result) => result.roundCreated)).toHaveLength(1)
    const stored = await rounds.getPullRequest(fixtureRepository, fixturePullRequest.number)
    expect(await rounds.listReviewRounds(stored!.id)).toHaveLength(1)
  })

  it('creates a new immutable round for a new head without altering the old round', async () => {
    const nextSnapshot = {
      ...fixturePullRequest,
      head: {...fixturePullRequest.head, sha: '3333333333333333333333333333333333333333'},
      updatedAt: '2026-09-21T05:30:00.000Z',
    }
    const {service, rounds} = buildService([fixturePullRequest, nextSnapshot])
    const input = {
      owner: fixtureRepository.owner,
      name: fixtureRepository.name,
      pullRequestNumber: fixturePullRequest.number,
    }

    const first = await service.importPullRequest(`Bearer ${token}`, input)
    const originalBytes = JSON.stringify(first.reviewRound)
    const second = await service.importPullRequest(`Bearer ${token}`, input)

    expect(second.reviewRound.id).not.toBe(first.reviewRound.id)
    expect(second.reviewRound.originalHeadSha).toBe(nextSnapshot.head.sha)
    const storedRounds = await rounds.listReviewRounds(first.pullRequest.id)
    expect(storedRounds).toHaveLength(2)
    expect(JSON.stringify(storedRounds[0])).toBe(originalBytes)
  })

  it('does not persist or return private metadata if access is lost during import', async () => {
    const {service, rounds} = buildService([fixturePullRequest], ['allowed', 'denied'])

    await expect(
      service.importPullRequest(`Bearer ${token}`, {
        owner: fixtureRepository.owner,
        name: fixtureRepository.name,
        pullRequestNumber: fixturePullRequest.number,
      }),
    ).rejects.toMatchObject({code: 'REPOSITORY_ACCESS_DENIED'})
    await expect(
      rounds.getPullRequest(fixtureRepository, fixturePullRequest.number),
    ).resolves.toBeNull()
  })

  it('exposes only read capabilities and read methods on the GitHub adapter', () => {
    const {github} = buildService()
    const methodNames = Object.getOwnPropertyNames(Object.getPrototypeOf(github)).filter(
      (name) => name !== 'constructor' && name !== 'key',
    )

    expect(github.capabilities).toEqual({
      metadata: 'read',
      contents: 'read',
      pullRequests: 'read',
    })
    expect(methodNames.sort()).toEqual(['getPullRequest', 'getRepository', 'listPullRequests'])
    expect(methodNames.some((name) => /create|delete|merge|mutate|update|write/i.test(name))).toBe(
      false,
    )
  })
})
