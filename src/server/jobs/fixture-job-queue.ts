import {randomUUID} from 'node:crypto'

import type {EnqueueJobInput, Job, JobKind, JobQueue} from './job-queue'

interface FixtureJob extends Job {
  leaseOwner?: string
  leaseExpiresAt?: Date
  lastErrorCode?: string
}

export class FixtureJobQueue implements JobQueue {
  private readonly jobs = new Map<string, FixtureJob>()

  async enqueue<TPayload>(input: EnqueueJobInput<TPayload>): Promise<Job<TPayload>> {
    const existing = [...this.jobs.values()].find(
      (job) => job.kind === input.kind && job.idempotencyKey === input.idempotencyKey,
    )
    if (existing) return existing as Job<TPayload>

    const job: FixtureJob = {
      id: randomUUID(),
      kind: input.kind,
      state: 'queued',
      payload: input.payload,
      availableAt: input.availableAt ?? new Date(),
      attempts: 0,
      idempotencyKey: input.idempotencyKey,
      correlationId: input.correlationId,
    }
    this.jobs.set(job.id, job)
    return job as Job<TPayload>
  }

  async lease(kinds: JobKind[], leaseOwner: string, leaseDurationMs: number) {
    const now = new Date()
    const candidate = [...this.jobs.values()]
      .filter(
        (job) =>
          kinds.includes(job.kind) &&
          job.availableAt <= now &&
          (job.state === 'queued' ||
            (job.state === 'leased' && Boolean(job.leaseExpiresAt && job.leaseExpiresAt <= now))),
      )
      .sort((left, right) => left.availableAt.getTime() - right.availableAt.getTime())[0]

    if (!candidate) return null

    candidate.state = 'leased'
    candidate.leaseOwner = leaseOwner
    candidate.leaseExpiresAt = new Date(now.getTime() + leaseDurationMs)
    candidate.attempts += 1
    return candidate
  }

  async complete(jobId: string, leaseOwner: string) {
    const job = this.requireLease(jobId, leaseOwner)
    job.state = 'completed'
    job.leaseOwner = undefined
    job.leaseExpiresAt = undefined
  }

  async fail(jobId: string, leaseOwner: string, errorCode: string) {
    const job = this.requireLease(jobId, leaseOwner)
    job.state = 'failed'
    job.lastErrorCode = errorCode
    job.leaseOwner = undefined
    job.leaseExpiresAt = undefined
  }

  private requireLease(jobId: string, leaseOwner: string) {
    const job = this.jobs.get(jobId)
    if (!job || job.state !== 'leased' || job.leaseOwner !== leaseOwner) {
      throw new Error('Job lease is missing or belongs to another worker.')
    }
    return job
  }
}
