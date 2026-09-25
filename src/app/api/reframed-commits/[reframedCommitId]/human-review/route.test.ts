import {describe, expect, it} from 'vitest'

import {
  FIXTURE_SESSION_TOKEN,
  fixtureQnnRound,
  fixtureReviewStackRound,
} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

const target = {
  repository: {
    owner: fixtureReviewStackRound.repository.owner,
    name: fixtureReviewStackRound.repository.name,
  },
  pullRequestNumber: fixtureReviewStackRound.pullRequestNumber,
  reviewRoundId: fixtureReviewStackRound.id,
  baseSha: fixtureReviewStackRound.baseSha,
  originalHeadSha: fixtureReviewStackRound.originalHeadSha,
  stackRevisionId: 'stack-r4',
  reframedCommitId: 'commit-lifecycle',
}

function request(ifMatch: string, expectedVersion = 0) {
  return new Request(
    'http://localhost/api/reframed-commits/commit-lifecycle/human-review',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FIXTURE_SESSION_TOKEN}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'route-review-approve-0001',
        'If-Match': ifMatch,
        Origin: 'http://localhost',
      },
      body: JSON.stringify({target, action: 'approve', expectedVersion}),
    },
  )
}

describe('human review route', () => {
  it('requires If-Match to equal the body compare-and-swap version', async () => {
    const response = await POST(request('W/"1"'), {
      params: Promise.resolve({reframedCommitId: 'commit-lifecycle'}),
    })

    expect(response.status).toBe(412)
    expect(response.headers.get('cache-control')).toContain('no-store')
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'REVIEW_CONFLICT',
        message: 'If-Match and expectedVersion must identify the same review version.',
      },
    })
  })

  it('appends an exact-target fixture Senior approval with an ETag', async () => {
    const response = await POST(request('W/"0"'), {
      params: Promise.resolve({reframedCommitId: 'commit-lifecycle'}),
    })

    expect(response.status).toBe(201)
    expect(response.headers.get('etag')).toBe('W/"1"')
    await expect(response.json()).resolves.toMatchObject({
      event: {
        target,
        action: 'approve',
        actorId: '1001',
      },
      state: {
        target,
        status: 'approved',
        version: 1,
      },
    })
  })

  it('records a QNN Rephrased Commit approval against its exact Round and Active Stack', async () => {
    const qnnTarget = {
      repository: {
        owner: fixtureQnnRound.repository.owner,
        name: fixtureQnnRound.repository.name,
      },
      pullRequestNumber: fixtureQnnRound.pullRequestNumber,
      reviewRoundId: fixtureQnnRound.id,
      baseSha: fixtureQnnRound.baseSha,
      originalHeadSha: fixtureQnnRound.originalHeadSha,
      stackRevisionId: 'stack-qnn-r4',
      reframedCommitId: 'commit-htp-fp16-init',
    }
    const response = await POST(
      new Request(
        'http://localhost/api/reframed-commits/commit-htp-fp16-init/human-review',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${FIXTURE_SESSION_TOKEN}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'route-qnn-review-approve-0001',
            'If-Match': 'W/"0"',
            Origin: 'http://localhost',
          },
          body: JSON.stringify({target: qnnTarget, action: 'approve', expectedVersion: 0}),
        },
      ),
      {params: Promise.resolve({reframedCommitId: 'commit-htp-fp16-init'})},
    )

    expect(response.status).toBe(201)
    expect(response.headers.get('etag')).toBe('W/"1"')
    await expect(response.json()).resolves.toMatchObject({
      event: {
        target: qnnTarget,
        action: 'approve',
        actorId: '1001',
      },
      state: {
        target: qnnTarget,
        status: 'approved',
        version: 1,
      },
    })
  })
})
