import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto'

import type {ReviewStackAgentResult} from '@/server/reviewstack/contract'
import {AgentTaskError} from './errors'
import {
  AGENT_PROTOCOL_VERSION,
  AGENT_TASK_TOKEN_PREFIX,
  type ActiveStackSelection,
  type AgentResultAttemptRecord,
  type AgentTaskEnvelope,
  type AgentTaskRecord,
  type AgentTaskTarget,
  type StackRevisionSummary,
} from './types'

interface CreateTaskInput {
  readonly target: AgentTaskTarget
  readonly createdBy: string
  readonly idempotencyKey: string
  readonly requestFingerprint: string
  readonly expiresAt: string
}

interface ResultReservationInput {
  readonly taskId: string
  readonly idempotencyKey: string
  readonly bundleSha256: string
  readonly createAttempt: () => Promise<{attemptId: string; created: boolean}>
}

interface ActivationInput {
  readonly reviewRoundId: string
  readonly stackRevisionId: string
  readonly expectedActiveVersion: number
  readonly idempotencyKey: string
  readonly selectedBy: string
}

function hash(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex')
}

function secureEqual(left: string, right: string) {
  const leftBytes = Buffer.from(left)
  const rightBytes = Buffer.from(right)
  return leftBytes.byteLength === rightBytes.byteLength && timingSafeEqual(leftBytes, rightBytes)
}

export class InMemoryAgentTaskStore {
  private readonly tasks = new Map<string, AgentTaskRecord>()
  private readonly issueIdempotency = new Map<string, {fingerprint: string; taskId: string}>()
  private readonly resultIdempotency = new Map<string, {bundleSha256: string; attemptId: string}>()
  private readonly revisions = new Map<string, StackRevisionSummary>()
  private readonly activeStacks = new Map<string, ActiveStackSelection>()
  private readonly activationIdempotency = new Map<
    string,
    {fingerprint: string; selection: ActiveStackSelection}
  >()
  private readonly locks = new Map<string, Promise<void>>()

  constructor(
    private readonly now: () => Date = () => new Date(),
    private readonly idFactory: () => string = randomUUID,
    private readonly tokenSecret = 'fixture-agent-task-token-secret-change-me',
  ) {}

  createTask(input: CreateTaskInput) {
    const issueKey = `${input.createdBy}:${input.target.reviewRoundId}:${input.idempotencyKey}`
    const fingerprint = hash(JSON.stringify({target: input.target, request: input.requestFingerprint}))
    const existingIssue = this.issueIdempotency.get(issueKey)
    if (existingIssue) {
      if (existingIssue.fingerprint !== fingerprint) {
        throw new AgentTaskError(
          'IDEMPOTENCY_CONFLICT',
          'The idempotency key was already used for a different task request.',
        )
      }
      const task = this.tasks.get(existingIssue.taskId)!
      return {task, taskToken: this.deriveToken(task.envelope.taskId), created: false}
    }

    const taskId = `task_${this.idFactory().replaceAll('-', '')}`
    const taskToken = this.deriveToken(taskId)
    const createdAt = this.now().toISOString()
    const envelope: AgentTaskEnvelope = Object.freeze({
      protocolVersion: AGENT_PROTOCOL_VERSION,
      taskId,
      capability: 'generate_stack',
      repository: Object.freeze({...input.target.repository}),
      pullRequestNumber: input.target.pullRequestNumber,
      reviewRoundId: input.target.reviewRoundId,
      baseSha: input.target.baseSha,
      originalHeadSha: input.target.originalHeadSha,
      classificationPolicyRef:
        'https://reviewstack.local/policies/classification/reviewstack-default/1.0',
      schemaReferences: Object.freeze({
        task: 'https://reviewstack.local/schemas/agent/v1/task.schema.json',
        result: 'https://reviewstack.local/schemas/reviewstack/v1/agent-result.schema.json',
        manifest: 'https://reviewstack.local/schemas/reviewstack/v1/manifest.schema.json',
      }),
      resultArchive: Object.freeze({
        mediaType: 'application/zip',
        format: 'zip',
        fileExtension: '.reviewstack',
      }),
      expiresAt: input.expiresAt,
    })
    const task: AgentTaskRecord = {
      envelope,
      createdBy: input.createdBy,
      createdAt,
      tokenDigest: hash(taskToken),
      state: 'open',
      attempts: [],
    }
    this.tasks.set(taskId, task)
    this.issueIdempotency.set(issueKey, {fingerprint, taskId})
    return {task, taskToken, created: true}
  }

  getTask(taskId: string) {
    const task = this.tasks.get(taskId)
    if (!task) return null
    this.expireIfNeeded(task)
    return task
  }

  /** Rehydrates the local execution cache from the durable database projection. */
  restoreTask(task: AgentTaskRecord) {
    const existing = this.tasks.get(task.envelope.taskId)
    if (existing) return existing
    this.tasks.set(task.envelope.taskId, task)
    for (const attempt of task.attempts) {
      this.resultIdempotency.set(`${task.envelope.taskId}:${attempt.idempotencyKey}`, {
        bundleSha256: attempt.bundleSha256,
        attemptId: attempt.attemptId,
      })
    }
    return task
  }

  restoreRevision(revision: StackRevisionSummary) {
    this.revisions.set(revision.id, revision)
    return revision
  }

  restoreActiveStack(selection: ActiveStackSelection) {
    this.activeStacks.set(selection.reviewRoundId, selection)
    return selection
  }

  allTasks() {
    return [...this.tasks.values()]
  }

  revokePullRequestTasks(target: {
    repository: {owner: string; name: string}
    pullRequestNumber: number
  }) {
    const snapshots: Array<{taskId: string; state: AgentTaskRecord['state']}> = []
    for (const task of this.tasks.values()) {
      if (
        task.envelope.repository.owner.toLowerCase() !== target.repository.owner.toLowerCase() ||
        task.envelope.repository.name.toLowerCase() !== target.repository.name.toLowerCase() ||
        task.envelope.pullRequestNumber !== target.pullRequestNumber
      ) continue
      snapshots.push({taskId: task.envelope.taskId, state: task.state})
      task.state = 'revoked'
    }
    return snapshots
  }

  restoreRevokedTasks(snapshots: readonly {taskId: string; state: AgentTaskRecord['state']}[]) {
    for (const snapshot of snapshots) {
      const task = this.tasks.get(snapshot.taskId)
      if (task?.state === 'revoked') task.state = snapshot.state
    }
  }

  clearReviewRounds(reviewRoundIds: readonly string[]) {
    const ids = new Set(reviewRoundIds)
    for (const roundId of ids) this.activeStacks.delete(roundId)
    for (const [revisionId, revision] of this.revisions) {
      if (ids.has(revision.reviewRoundId)) this.revisions.delete(revisionId)
    }
  }

  verifyTaskToken(taskId: string, token: string) {
    const task = this.getTask(taskId)
    if (!task || !secureEqual(task.tokenDigest, hash(token))) {
      throw new AgentTaskError('AUTHENTICATION_REQUIRED', 'The task credential is invalid.')
    }
    this.assertTaskCredentialActive(task)
    return task
  }

  claimExternal(taskId: string, token: string) {
    const task = this.verifyTaskToken(taskId, token)
    if (task.state === 'open') task.state = 'processing'
    return task
  }

  async reserveResult(input: ResultReservationInput) {
    return this.withLock(input.taskId, async () => {
      const task = this.tasks.get(input.taskId)
      if (!task) throw new AgentTaskError('TASK_NOT_FOUND', 'Agent task not found.')
      this.expireIfNeeded(task)
      this.assertTaskCredentialActive(task)

      const resultKey = `${input.taskId}:${input.idempotencyKey}`
      const replay = this.resultIdempotency.get(resultKey)
      if (replay) {
        if (replay.bundleSha256 !== input.bundleSha256) {
          throw new AgentTaskError(
            'IDEMPOTENCY_CONFLICT',
            'The result idempotency key was reused with different content.',
          )
        }
        const attempt = task.attempts.find((candidate) => candidate.attemptId === replay.attemptId)
        if (!attempt) throw new Error('Result idempotency record is missing its attempt.')
        return {attempt, created: false}
      }
      if (task.state === 'succeeded') {
        throw new AgentTaskError('TASK_ALREADY_SUCCEEDED', 'This task already has a verified result.')
      }
      if (task.attempts.some((attempt) =>
        attempt.state === 'quarantined' || attempt.state === 'validating')) {
        throw new AgentTaskError(
          'INVALID_REQUEST',
          'A result for this task is already being validated.',
        )
      }
      const sameBundle = task.attempts.find(
        (attempt) => attempt.bundleSha256 === input.bundleSha256,
      )
      if (sameBundle) {
        this.resultIdempotency.set(resultKey, {
          bundleSha256: input.bundleSha256,
          attemptId: sameBundle.attemptId,
        })
        return {attempt: sameBundle, created: false}
      }

      const createdAttempt = await input.createAttempt()
      const attempt: AgentResultAttemptRecord = {
        attemptId: createdAttempt.attemptId,
        idempotencyKey: input.idempotencyKey,
        bundleSha256: input.bundleSha256,
        submittedAt: this.now().toISOString(),
        state: 'quarantined',
      }
      task.attempts.push(attempt)
      this.resultIdempotency.set(resultKey, {
        bundleSha256: input.bundleSha256,
        attemptId: attempt.attemptId,
      })
      task.state = 'processing'
      return {attempt, created: true}
    })
  }

  reconcileAttempt(
    taskId: string,
    attemptId: string,
    state: AgentResultAttemptRecord['state'],
    result?: ReviewStackAgentResult,
    diagnostic?: AgentResultAttemptRecord['diagnostic'],
  ) {
    const task = this.tasks.get(taskId)
    const attempt = task?.attempts.find((candidate) => candidate.attemptId === attemptId)
    if (!task || !attempt) return null
    if (attempt.state === 'verified' || attempt.state === 'invalid') return task
    attempt.state = state
    attempt.diagnostic = diagnostic

    if (state === 'invalid') {
      attempt.completedAt = this.now().toISOString()
      task.state = 'open'
    } else if (state === 'verified' && result) {
      if (!task.publishedStackRevisionId) {
        const commits = result.stack.commits
        const revision: StackRevisionSummary = Object.freeze({
          id: attemptId,
          taskId,
          reviewRoundId: task.envelope.reviewRoundId,
          revisionNumber:
            this.listRevisionsUnsafe(task.envelope.reviewRoundId).length + 1,
          title: result.stack.title,
          generator: Object.freeze({...result.generator}),
          unitCount: commits.length,
          highCount: commits.filter((commit) => commit.reviewLevel === 'high').length,
          lowCount: commits.filter((commit) => commit.reviewLevel === 'low').length,
          uncertainCount: commits.filter((commit) => commit.reviewLevel === 'uncertain').length,
          publishedAt: this.now().toISOString(),
          state: 'verified',
        })
        this.revisions.set(revision.id, revision)
        task.publishedStackRevisionId = revision.id
        attempt.publishedStackRevisionId = revision.id
      }
      attempt.completedAt = this.now().toISOString()
      task.state = 'succeeded'
    } else if (state === 'verified') {
      attempt.state = 'invalid'
      attempt.completedAt = this.now().toISOString()
      attempt.diagnostic = {
        code: 'VALIDATION_INTERNAL_ERROR',
        message: 'The verified result could not be published. Submit the bundle again.',
      }
      task.state = 'open'
    } else {
      task.state = 'processing'
    }
    return task
  }

  listRevisions(reviewRoundId: string) {
    return this.listRevisionsUnsafe(reviewRoundId)
  }

  getRevision(stackRevisionId: string) {
    return this.revisions.get(stackRevisionId) ?? null
  }

  activate(input: ActivationInput) {
    const idempotencyKey = `${input.selectedBy}:${input.reviewRoundId}:${input.idempotencyKey}`
    const fingerprint = hash(
      JSON.stringify({
        stackRevisionId: input.stackRevisionId,
        expectedActiveVersion: input.expectedActiveVersion,
      }),
    )
    const replay = this.activationIdempotency.get(idempotencyKey)
    if (replay) {
      if (replay.fingerprint !== fingerprint) {
        throw new AgentTaskError(
          'IDEMPOTENCY_CONFLICT',
          'The activation idempotency key was reused with different input.',
        )
      }
      return {selection: replay.selection, changed: false}
    }

    const revision = this.revisions.get(input.stackRevisionId)
    if (!revision || revision.reviewRoundId !== input.reviewRoundId) {
      throw new AgentTaskError(
        'STACK_NOT_VERIFIED',
        'Only a verified Stack Revision from this Review Round can become active.',
      )
    }
    const current = this.activeStacks.get(input.reviewRoundId)
    const currentVersion = current?.version ?? 0
    if (currentVersion !== input.expectedActiveVersion) {
      throw new AgentTaskError(
        'ACTIVATION_CONFLICT',
        'The Active Stack changed. Reload the revision list before retrying.',
        {expectedActiveVersion: input.expectedActiveVersion, actualActiveVersion: currentVersion},
      )
    }
    const selection = Object.freeze({
      reviewRoundId: input.reviewRoundId,
      stackRevisionId: input.stackRevisionId,
      version: currentVersion + 1,
      selectedBy: input.selectedBy,
      selectedAt: this.now().toISOString(),
    })
    this.activeStacks.set(input.reviewRoundId, selection)
    this.activationIdempotency.set(idempotencyKey, {fingerprint, selection})
    return {selection, changed: true}
  }

  getActiveStack(reviewRoundId: string) {
    return this.activeStacks.get(reviewRoundId) ?? null
  }

  private deriveToken(taskId: string) {
    return `${AGENT_TASK_TOKEN_PREFIX}${createHmac('sha256', this.tokenSecret)
      .update(taskId)
      .digest('base64url')}`
  }

  private expireIfNeeded(task: AgentTaskRecord) {
    if (
      !['succeeded', 'expired', 'revoked'].includes(task.state) &&
      this.now().getTime() >= Date.parse(task.envelope.expiresAt)
    ) {
      task.state = 'expired'
    }
  }

  private assertTaskCredentialActive(task: AgentTaskRecord) {
    if (this.now().getTime() >= Date.parse(task.envelope.expiresAt)) {
      throw new AgentTaskError('TASK_EXPIRED', 'The agent task expired.')
    }
    if (task.state === 'revoked') {
      throw new AgentTaskError('AUTHENTICATION_REQUIRED', 'The task credential is no longer valid.')
    }
  }

  private listRevisionsUnsafe(reviewRoundId: string) {
    return [...this.revisions.values()]
      .filter((revision) => revision.reviewRoundId === reviewRoundId)
      .sort((left, right) => left.revisionNumber - right.revisionNumber)
  }

  private async withLock<T>(key: string, operation: () => Promise<T>) {
    const previous = this.locks.get(key) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>((resolve) => {
      release = resolve
    })
    const chain = previous.then(() => current)
    this.locks.set(key, chain)
    await previous
    try {
      return await operation()
    } finally {
      release()
      if (this.locks.get(key) === chain) this.locks.delete(key)
    }
  }
}
