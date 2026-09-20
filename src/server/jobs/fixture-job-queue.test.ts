import {describe, expect, it} from 'vitest'

import {FixtureJobQueue} from './fixture-job-queue'

describe('FixtureJobQueue', () => {
  it('deduplicates enqueue by job kind and idempotency key', async () => {
    const queue = new FixtureJobQueue()
    const first = await queue.enqueue({
      kind: 'fixture-refresh',
      payload: {workspace: 'fixture'},
      idempotencyKey: 'workspace:fixture',
      correlationId: 'correlation-1',
    })
    const second = await queue.enqueue({
      kind: 'fixture-refresh',
      payload: {workspace: 'fixture'},
      idempotencyKey: 'workspace:fixture',
      correlationId: 'correlation-2',
    })

    expect(second.id).toBe(first.id)
  })

  it('requires the active lease owner to complete a job', async () => {
    const queue = new FixtureJobQueue()
    await queue.enqueue({
      kind: 'fixture-refresh',
      payload: {},
      idempotencyKey: 'refresh:1',
      correlationId: 'correlation-1',
    })

    const job = await queue.lease(['fixture-refresh'], 'worker-a', 30_000)
    expect(job?.state).toBe('leased')
    await expect(queue.complete(job!.id, 'worker-b')).rejects.toThrow('another worker')

    await queue.complete(job!.id, 'worker-a')
    expect(job?.state).toBe('completed')
  })
})
