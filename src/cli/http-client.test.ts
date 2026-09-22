import {describe, expect, it, vi} from 'vitest'

import type {HttpTransport} from './contracts'
import {MemoryCredentialStore} from './credentials'
import {AgentTaskHttpClient, resultIdempotencyKey} from './http-client'

const TOKEN = 'test-token-that-is-long-enough'

async function clientWith(response: Response) {
  const credentials = new MemoryCredentialStore()
  await credentials.save(TOKEN)
  const transport = vi.fn<HttpTransport>(async () => response)
  return {
    client: new AgentTaskHttpClient('https://reviewstack.example/', credentials, transport),
    transport,
  }
}

describe('Agent task HTTP client', () => {
  it('uses authenticated no-store task pull requests without putting tokens in URLs', async () => {
    const {client, transport} = await clientWith(Response.json({taskId: 'task-1'}))

    await client.pullTask('task-1')

    expect(transport).toHaveBeenCalledOnce()
    const [url, init] = transport.mock.calls[0]
    expect(url).toBe('https://reviewstack.example/api/agent-tasks/task-1/bundle')
    expect(url).not.toContain(TOKEN)
    expect(init).toMatchObject({method: 'GET', cache: 'no-store', redirect: 'error'})
    expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${TOKEN}`)
  })

  it('sends stable idempotency and content digest headers for result push', async () => {
    const {client, transport} = await clientWith(Response.json({accepted: true}, {status: 202}))
    const bundle = Buffer.from('deterministic review stack bytes')
    const expectedKey = resultIdempotencyKey('task-1', bundle)

    const result = await client.pushResult({bundle, taskId: 'task-1'})

    const [url, init] = transport.mock.calls[0]
    const headers = new Headers(init.headers)
    expect(url).toBe('https://reviewstack.example/api/agent-tasks/task-1/results')
    expect(init.method).toBe('POST')
    expect(headers.get('Content-Type')).toBe('application/zip')
    expect(headers.get('Idempotency-Key')).toBe(expectedKey)
    expect(headers.get('X-ReviewStack-Filename')).toBe('result.reviewstack')
    expect(headers.get('X-Review-Stack-SHA256')).toMatch(/^[a-f0-9]{64}$/)
    expect(result.idempotencyKey).toBe(expectedKey)
  })

  it('redacts a reflected token from remote error text', async () => {
    const {client} = await clientWith(
      Response.json({error: {message: `Rejected Bearer ${TOKEN} and ${TOKEN}`}}, {status: 401}),
    )

    await expect(client.taskStatus('task-1')).rejects.toMatchObject({
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Rejected Bearer [REDACTED] and [REDACTED]',
    })
  })

  it('derives stable keys only for identical result bytes', () => {
    const first = resultIdempotencyKey('task-1', Buffer.from('same'))
    expect(resultIdempotencyKey('task-1', Buffer.from('same'))).toBe(first)
    expect(resultIdempotencyKey('task-1', Buffer.from('different'))).not.toBe(first)
  })

  it('maps server bundle diagnostics to the stable CLI bundle error', async () => {
    const {client} = await clientWith(
      Response.json(
        {error: {code: 'FINAL_TREE_MISMATCH', message: 'The final tree differs.'}},
        {status: 400},
      ),
    )

    await expect(client.taskStatus('task-1')).rejects.toMatchObject({
      code: 'BUNDLE_INVALID',
      message: 'The final tree differs.',
    })
  })
})
