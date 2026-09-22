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
    const body = await response.json()
    expect(body).toMatchObject({protocolVersion: '1.0'})
    expect(body.repositories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({owner: 'octo-org', name: 'payments-platform'}),
        expect.objectContaining({owner: 'octo-labs', name: 'checkout-platform'}),
      ]),
    )
  })
})

