import {describe, expect, it} from 'vitest'

import {GET as getTaskStatus} from '@/app/api/agent-tasks/[taskId]/route'
import {GET as pullTask} from '@/app/api/agent-tasks/[taskId]/bundle/route'
import {
  FIXTURE_SESSION_TOKEN,
  fixtureReviewStackRound,
} from '@/server/github/fixture/fixture-data'
import {POST} from './route'

function createRequest(idempotencyKey: string, authorization = `Bearer ${FIXTURE_SESSION_TOKEN}`) {
  return new Request(
    `http://localhost/api/rounds/${fixtureReviewStackRound.id}/agent-tasks`,
    {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
        Origin: 'http://localhost',
      },
      body: JSON.stringify({capability: 'generate_stack'}),
    },
  )
}

describe('agent task routes', () => {
  it('fails closed before revealing a private task target without authentication', async () => {
    const response = await POST(createRequest('route-issue-key-0001', ''), {
      params: Promise.resolve({roundId: fixtureReviewStackRound.id}),
    })
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(JSON.stringify(body)).not.toContain('checkout-platform')
  })

  it('issues and pulls one exact-SHA task using its scoped token', async () => {
    const response = await POST(createRequest('route-issue-key-0002'), {
      params: Promise.resolve({roundId: fixtureReviewStackRound.id}),
    })
    const issued = await response.json()

    expect(response.status).toBe(201)
    expect(issued).toMatchObject({
      capability: 'generate_stack',
      repository: {owner: 'octo-labs', name: 'checkout-platform'},
      pullRequestNumber: 184,
      reviewRoundId: fixtureReviewStackRound.id,
      baseSha: fixtureReviewStackRound.baseSha,
      originalHeadSha: fixtureReviewStackRound.originalHeadSha,
      resultArchive: {mediaType: 'application/zip'},
    })
    const taskToken = response.headers.get('review-stack-task-token')
    expect(taskToken).toMatch(/^rst_task_/)
    expect(JSON.stringify(issued)).not.toContain(taskToken)

    const pulledResponse = await pullTask(
      new Request(`http://localhost/api/agent-tasks/${issued.taskId}/bundle`, {
        headers: {Authorization: `Bearer ${taskToken}`},
      }),
      {params: Promise.resolve({taskId: issued.taskId})},
    )
    const pulled = await pulledResponse.json()
    expect(pulledResponse.status).toBe(200)
    expect(pulled).toEqual(issued)

    const statusResponse = await getTaskStatus(
      new Request(`http://localhost/api/agent-tasks/${issued.taskId}`, {
        headers: {Authorization: `Bearer ${taskToken}`},
      }),
      {params: Promise.resolve({taskId: issued.taskId})},
    )
    await expect(statusResponse.json()).resolves.toMatchObject({state: 'processing'})

    const zipResponse = await pullTask(
      new Request(`http://localhost/api/agent-tasks/${issued.taskId}/bundle`, {
        headers: {
          Accept: 'application/zip',
          Authorization: `Bearer ${taskToken}`,
        },
      }),
      {params: Promise.resolve({taskId: issued.taskId})},
    )
    expect(zipResponse.status).toBe(200)
    expect(zipResponse.headers.get('content-type')).toBe('application/zip')
    expect(Buffer.from(await zipResponse.arrayBuffer()).subarray(0, 2).toString()).toBe('PK')
  })

  it('rejects cross-origin task creation before issuing a credential', async () => {
    const request = createRequest('route-issue-key-0003')
    request.headers.set('Origin', 'https://attacker.invalid')
    const response = await POST(request, {
      params: Promise.resolve({roundId: fixtureReviewStackRound.id}),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'INVALID_REQUEST'},
    })
  })
})
