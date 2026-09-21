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
})

