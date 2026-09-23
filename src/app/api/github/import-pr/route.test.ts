import {describe, expect, it} from 'vitest'

import {
  FIXTURE_SESSION_TOKEN,
  fixturePullRequest,
  fixtureRepository,
} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

function importRequest(authorization?: string) {
  return new Request('http://localhost/api/github/import-pr', {
    method: 'POST',
    body: JSON.stringify({
      owner: fixtureRepository.owner,
      repository: fixtureRepository.name,
      pullRequestNumber: fixturePullRequest.number,
    }),
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost',
      ...(authorization ? {Authorization: authorization} : {}),
    },
  })
}

describe('GitHub pull request import route', () => {
  it('does not return private PR metadata without current repository authorization', async () => {
    const response = await POST(importRequest())
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(JSON.stringify(body)).not.toContain(fixturePullRequest.title)
    expect(JSON.stringify(body)).not.toContain(fixturePullRequest.head.sha)
  })

  it('imports an exact base/head tuple and idempotently reuses its round', async () => {
    const authorization = `Bearer ${FIXTURE_SESSION_TOKEN}`

    const first = await POST(importRequest(authorization))
    const second = await POST(importRequest(authorization))
    const firstBody = await first.json()
    const secondBody = await second.json()

    expect(first.status).toBe(201)
    expect(second.status).toBe(200)
    expect(firstBody).toMatchObject({
      protocolVersion: '1.0',
      repository: {id: fixtureRepository.githubRepositoryId},
      pullRequest: {
        number: fixturePullRequest.number,
        base: {sha: fixturePullRequest.base.sha},
        head: {sha: fixturePullRequest.head.sha},
      },
      reviewRound: {
        baseSha: fixturePullRequest.base.sha,
        originalHeadSha: fixturePullRequest.head.sha,
        status: 'current',
      },
      roundCreated: true,
    })
    expect(secondBody.reviewRound).toEqual(firstBody.reviewRound)
    expect(secondBody.roundCreated).toBe(false)
  })

  it('standardizes import pipeline for onnxruntime/onnxruntime-qnn PR #42', async () => {
    const authorization = `Bearer ${FIXTURE_SESSION_TOKEN}`
    const request = new Request('http://localhost/api/github/import-pr', {
      method: 'POST',
      body: JSON.stringify({
        owner: 'onnxruntime',
        repository: 'onnxruntime-qnn',
        pullRequestNumber: 42,
      }),
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost',
        Authorization: authorization,
      },
    })

    const response = await POST(request)
    const body = await response.json()

    expect([200, 201]).toContain(response.status)
    expect(body).toMatchObject({
      protocolVersion: '1.0',
      pullRequest: {
        number: 42,
        base: {sha: '8a11b02000000000000000000000000000000000'},
        head: {sha: 'd79f2c1000000000000000000000000000000000'},
      },
      reviewRound: {
        baseSha: '8a11b02000000000000000000000000000000000',
        originalHeadSha: 'd79f2c1000000000000000000000000000000000',
      },
    })
  })
})

