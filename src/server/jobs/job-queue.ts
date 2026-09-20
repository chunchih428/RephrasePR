export type JobKind = 'fixture-refresh' | 'validate-stack' | 'compare-stacks' | 'notify'
export type JobState = 'queued' | 'leased' | 'completed' | 'failed'

export interface Job<TPayload = unknown> {
  id: string
  kind: JobKind
  state: JobState
  payload: TPayload
  availableAt: Date
  attempts: number
  idempotencyKey: string
  correlationId: string
}

export interface EnqueueJobInput<TPayload> {
  kind: JobKind
  payload: TPayload
  idempotencyKey: string
  correlationId: string
  availableAt?: Date
}

export interface JobQueue {
  enqueue<TPayload>(input: EnqueueJobInput<TPayload>): Promise<Job<TPayload>>
  lease(kinds: JobKind[], leaseOwner: string, leaseDurationMs: number): Promise<Job | null>
  complete(jobId: string, leaseOwner: string): Promise<void>
  fail(jobId: string, leaseOwner: string, errorCode: string): Promise<void>
}
