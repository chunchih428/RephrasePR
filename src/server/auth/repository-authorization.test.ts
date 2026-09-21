import {describe, expect, it} from 'vitest'

import {GitHubBoundaryError} from '@/server/github/errors'
import {fixtureRepository} from '@/server/github/fixture/fixture-data'
import {
  FixtureGitHubIdentityAdapter,
  FixtureRepositoryAuthorizationAdapter,
  fixtureDecisionKey,
} from './fixture-auth'
import {RepositoryAuthorizationService} from './repository-authorization'

const now = () => new Date('2026-09-21T05:00:00.000Z')
const identity = {provider: 'github' as const, providerUserId: 'user-1', login: 'reviewer'}

function createService(options?: {checkedAt?: string; status?: 'allowed' | 'denied' | 'unknown'}) {
  const identities = new FixtureGitHubIdentityAdapter([{token: 'session-token', identity}])
  const authorizations = new FixtureRepositoryAuthorizationAdapter(
    [],
    now,
    {
      [fixtureDecisionKey(identity.providerUserId, fixtureRepository)]: [
        {
          status: options?.status ?? 'allowed',
          checkedAt: options?.checkedAt ?? now().toISOString(),
          repository: fixtureRepository,
        },
      ],
    },
  )
  return new RepositoryAuthorizationService(identities, authorizations, now, 30_000)
}

describe('RepositoryAuthorizationService', () => {
  it('requires a valid explicit bearer credential', async () => {
    const service = createService()

    await expect(service.requireIdentity(null)).rejects.toMatchObject({
      code: 'AUTHENTICATION_REQUIRED',
    })
    await expect(service.requireIdentity('Bearer unknown')).rejects.toBeInstanceOf(
      GitHubBoundaryError,
    )
  })

  it('returns the authorized repository only for a fresh allowed decision', async () => {
    const service = createService()

    await expect(
      service.requireRepositoryAccess(
        'Bearer session-token',
        fixtureRepository,
        'source:read',
      ),
    ).resolves.toMatchObject({repository: fixtureRepository})
  })

  it.each([
    {name: 'denied', status: 'denied' as const, checkedAt: now().toISOString()},
    {name: 'unknown', status: 'unknown' as const, checkedAt: now().toISOString()},
    {name: 'stale', status: 'allowed' as const, checkedAt: '2026-09-21T04:59:00.000Z'},
    {name: 'future', status: 'allowed' as const, checkedAt: '2026-09-21T05:00:01.000Z'},
  ])('fails closed for a $name authorization result', async ({status, checkedAt}) => {
    const service = createService({status, checkedAt})

    await expect(
      service.requireRepositoryAccess(
        'Bearer session-token',
        fixtureRepository,
        'source:read',
      ),
    ).rejects.toMatchObject({code: 'REPOSITORY_ACCESS_DENIED'})
  })
})

