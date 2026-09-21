import {describe, expect, it} from 'vitest'

import {FIXTURE_SESSION_TOKEN} from '@/server/github/fixture/fixture-data'
import {GET} from './route'

describe('GitHub repositories route', () => {
  it('returns no private repository metadata without an authenticated session', async () => {
    const response = await GET(new Request('http://localhost/api/github/repositories'))
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(JSON.stringify(body)).not.toContain('payments-platform')
  })

  it('returns the authorized fixture repository with an explicit bearer session', async () => {
    const response = await GET(
      new Request('http://localhost/api/github/repositories', {
        headers: {Authorization: `Bearer ${FIXTURE_SESSION_TOKEN}`},
      }),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      protocolVersion: '1.0',
      repositories: [{owner: 'octo-org', name: 'payments-platform'}],
    })
  })
})

