import {describe, expect, it} from 'vitest'

import {fixtureQnnRound} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

function request(headers: Record<string, string>, body = new Uint8Array([1])) {
  return new Request(
    `http://localhost/api/fixture/rounds/${fixtureQnnRound.id}/review-stacks`,
    {method: 'POST', headers, body},
  )
}

describe('Review Round scoped Review Stack upload', () => {
  it('requires a same-origin request', async () => {
    const response = await POST(
      request({
        Origin: 'https://attacker.example',
        'Content-Type': 'application/vnd.reviewstack+zip',
        'X-ReviewStack-Filename': 'result.reviewstack',
      }),
      {params: Promise.resolve({roundId: fixtureQnnRound.id})},
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({error: {code: 'ORIGIN_INVALID'}})
  })

  it('rejects files outside the constrained .reviewstack format before quarantine', async () => {
    const response = await POST(
      request({
        Origin: 'http://localhost',
        'Content-Type': 'application/vnd.reviewstack+zip',
        'X-ReviewStack-Filename': 'result.zip',
      }),
      {params: Promise.resolve({roundId: fixtureQnnRound.id})},
    )

    expect(response.status).toBe(400)
    expect(response.headers.get('cache-control')).toContain('no-store')
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'BUNDLE_EXTENSION_INVALID'},
    })
  })

  it('does not accept an upload for an unknown Review Round', async () => {
    const response = await POST(
      request({
        Origin: 'http://localhost',
        'Content-Type': 'application/vnd.reviewstack+zip',
        'X-ReviewStack-Filename': 'result.reviewstack',
      }),
      {params: Promise.resolve({roundId: 'round-does-not-exist'})},
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'REVIEW_ROUND_NOT_FOUND'},
    })
  })
})
