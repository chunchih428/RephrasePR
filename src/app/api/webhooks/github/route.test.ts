import {createHmac} from 'node:crypto'

import {describe, expect, it} from 'vitest'

import {
  FIXTURE_WEBHOOK_SECRET,
  fixturePullRequest,
  fixtureRepository,
} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

function signedRequest(deliveryId: string) {
  const body = JSON.stringify({
    action: 'synchronize',
    installation: {id: fixtureRepository.installationId},
    repository: {
      id: fixtureRepository.githubRepositoryId,
      full_name: `${fixtureRepository.owner}/${fixtureRepository.name}`,
      visibility: fixtureRepository.visibility,
    },
    pull_request: {
      number: fixturePullRequest.number,
      base: {sha: fixturePullRequest.base.sha},
      head: {sha: fixturePullRequest.head.sha},
    },
  })
  return new Request('http://localhost/api/webhooks/github', {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/json',
      'X-GitHub-Delivery': deliveryId,
      'X-GitHub-Event': 'pull_request',
      'X-Hub-Signature-256': `sha256=${createHmac('sha256', FIXTURE_WEBHOOK_SECRET).update(body).digest('hex')}`,
    },
  })
}

describe('GitHub webhook route', () => {
  it('rejects malformed signatures before parsing or persisting a body', async () => {
    const response = await POST(
      new Request('http://localhost/api/webhooks/github', {
        method: 'POST',
        body: '{not-json',
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Delivery': 'invalid-signature-delivery',
          'X-GitHub-Event': 'pull_request',
          'X-Hub-Signature-256': `sha256=${'0'.repeat(64)}`,
        },
      }),
    )

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'WEBHOOK_SIGNATURE_INVALID'},
    })
  })

  it('acknowledges a persisted delivery and identifies an idempotent replay', async () => {
    const first = await POST(signedRequest('route-replay-delivery'))
    const replay = await POST(signedRequest('route-replay-delivery'))

    expect(first.status).toBe(202)
    expect(replay.status).toBe(202)
    await expect(first.json()).resolves.toEqual({
      deliveryId: 'route-replay-delivery',
      accepted: true,
      duplicate: false,
    })
    await expect(replay.json()).resolves.toEqual({
      deliveryId: 'route-replay-delivery',
      accepted: true,
      duplicate: true,
    })
  })

  it('fails closed outside local fixture mode before reading the request', async () => {
    const priorTier = process.env.REVIEW_STACK_DEPLOYMENT_TIER
    process.env.REVIEW_STACK_DEPLOYMENT_TIER = 'production'
    try {
      const response = await POST(
        new Request('https://review.example/api/webhooks/github', {
          method: 'POST',
          body: '{}',
        }),
      )
      expect(response.status).toBe(503)
      await expect(response.json()).resolves.toMatchObject({
        error: {code: 'FIXTURE_MODE_DISABLED'},
      })
    } finally {
      if (priorTier === undefined) delete process.env.REVIEW_STACK_DEPLOYMENT_TIER
      else process.env.REVIEW_STACK_DEPLOYMENT_TIER = priorTier
    }
  })
})
