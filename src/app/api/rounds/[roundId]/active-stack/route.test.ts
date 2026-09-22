import {describe, expect, it} from 'vitest'

import {FIXTURE_SESSION_TOKEN, fixtureReviewStackRound} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

function request(ifMatch: string) {
  return new Request(
    `http://localhost/api/rounds/${fixtureReviewStackRound.id}/active-stack`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FIXTURE_SESSION_TOKEN}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'route-activate-0001',
        'If-Match': ifMatch,
        Origin: 'http://localhost',
      },
      body: JSON.stringify({stackRevisionId: 'revision-fixture', expectedVersion: 0}),
    },
  )
}

describe('active stack route', () => {
  it('requires If-Match to equal the body compare-and-swap version', async () => {
    const response = await POST(request('W/"1"'), {
      params: Promise.resolve({roundId: fixtureReviewStackRound.id}),
    })

    expect(response.status).toBe(412)
    expect(response.headers.get('cache-control')).toContain('no-store')
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'ACTIVATION_CONFLICT',
        message: 'If-Match and expectedVersion must identify the same Active Stack version.',
      },
    })
  })

  it('rejects a missing or malformed If-Match header', async () => {
    const response = await POST(request('0'), {
      params: Promise.resolve({roundId: fixtureReviewStackRound.id}),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'INVALID_REQUEST'},
    })
  })
})
