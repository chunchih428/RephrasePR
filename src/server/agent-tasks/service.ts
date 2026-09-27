import {createHash} from 'node:crypto'

import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {REVIEWSTACK_LIMITS} from '@/server/reviewstack/contract'
import type {SafeDiagnostic} from '@/server/reviewstack/errors'
import {AgentTaskError} from './errors'
import {InMemoryAgentTaskStore} from './in-memory-store'
import type {
  AgentResultValidationPort,
  AgentTaskTargetPort,
  StackActivationAuthorizationPort,
} from './ports'
import {AGENT_TASK_TOKEN_PREFIX, type AgentTaskRecord, type AgentTaskTarget} from './types'

const idempotencyPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/
const taskIdPattern = /^[A-Za-z0-9_.:-]{1,128}$/
const cursorPattern = /^[A-Za-z0-9_-]{1,1024}$/

function requireIdempotencyKey(value: string | null) {
  if (!value || !idempotencyPattern.test(value)) {
    throw new AgentTaskError(
      'INVALID_IDEMPOTENCY_KEY',
      'A valid Idempotency-Key header is required.',
    )
  }
  return value
}

function bearerToken(authorizationHeader: string | null) {
  const match = /^Bearer ([A-Za-z0-9._~-]{1,512})$/.exec(authorizationHeader ?? '')
  return match?.[1] ?? null
}

function targetFor(task: AgentTaskRecord): AgentTaskTarget {
  return {
    repository: task.envelope.repository,
    pullRequestNumber: task.envelope.pullRequestNumber,
    reviewRoundId: task.envelope.reviewRoundId,
    baseSha: task.envelope.baseSha,
    originalHeadSha: task.envelope.originalHeadSha,
  }
}

function safeDiagnostic(value: SafeDiagnostic | undefined): SafeDiagnostic | undefined {
  if (!value) return undefined
  const details: Record<string, string | number | boolean> = {}
  for (const [key, detail] of Object.entries(value.details ?? {})) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)) continue
    if (typeof detail === 'string') details[key] = detail.slice(0, 200)
    else if (typeof detail === 'number' && Number.isFinite(detail)) details[key] = detail
    else if (typeof detail === 'boolean') details[key] = detail
  }
  return {
    code: value.code,
    message: String(value.message).slice(0, 1000) || 'The result did not pass validation.',
    ...(Object.keys(details).length > 0 ? {details} : {}),
  }
}

function decodeCursor(value: string | null) {
  if (!value) return 0
  if (!cursorPattern.test(value)) {
    throw new AgentTaskError('INVALID_REQUEST', 'The revision cursor is invalid.')
  }
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Object.keys(parsed).join(',') !== 'offset' ||
      !Number.isInteger((parsed as {offset?: unknown}).offset) ||
      Number((parsed as {offset: number}).offset) < 0
    ) throw new Error('invalid')
    return (parsed as {offset: number}).offset
  } catch {
    throw new AgentTaskError('INVALID_REQUEST', 'The revision cursor is invalid.')
  }
}

function encodeCursor(offset: number) {
  return Buffer.from(JSON.stringify({offset})).toString('base64url')
}

export class AgentTaskService {
  constructor(
    private readonly authorization: RepositoryAuthorizationService,
    private readonly targets: AgentTaskTargetPort,
    private readonly activationAuthorization: StackActivationAuthorizationPort,
    private readonly validation: AgentResultValidationPort,
    private readonly store: InMemoryAgentTaskStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createTask(
    authorizationHeader: string | null,
    reviewRoundId: string,
    idempotencyKeyValue: string | null,
    expiresInMinutes = 60,
  ) {
    const idempotencyKey = requireIdempotencyKey(idempotencyKeyValue)
    if (!Number.isInteger(expiresInMinutes) || expiresInMinutes < 5 || expiresInMinutes > 1440) {
      throw new AgentTaskError('INVALID_REQUEST', 'Task expiration must be from 5 to 1440 minutes.')
    }
    await this.authorization.requireIdentity(authorizationHeader)
    const target = await this.targets.findReviewRound(reviewRoundId)
    if (!target) throw new AgentTaskError('TASK_NOT_FOUND', 'Review Round not found.')
    const access = await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      target.repository,
      'stack:generate',
    )
    const expiresAt = new Date(this.now().getTime() + expiresInMinutes * 60_000).toISOString()
    return this.store.createTask({
      target,
      createdBy: access.identity.providerUserId,
      idempotencyKey,
      requestFingerprint: JSON.stringify({capability: 'generate_stack', expiresInMinutes}),
      expiresAt,
    })
  }

  async getTaskStatus(authorizationHeader: string | null, taskId: string) {
    this.assertTaskId(taskId)
    const task = await this.authorizeTask(authorizationHeader, taskId, false)
    await this.reconcileTask(task)
    return this.taskStatusDto(task)
  }

  async pullTask(authorizationHeader: string | null, taskId: string) {
    this.assertTaskId(taskId)
    const task = await this.authorizeTask(authorizationHeader, taskId, true)
    await this.reconcileTask(task)
    return task.envelope
  }

  async submitResult(input: {
    authorizationHeader: string | null
    taskId: string
    idempotencyKey: string | null
    originalName: string
    body: Buffer
  }) {
    this.assertTaskId(input.taskId)
    const token = bearerToken(input.authorizationHeader)
    if (!token?.startsWith(AGENT_TASK_TOKEN_PREFIX)) {
      throw new AgentTaskError('AUTHENTICATION_REQUIRED', 'A scoped task credential is required.')
    }
    const task = this.store.verifyTaskToken(input.taskId, token)
    await this.reconcileTask(task)
    if (!/^[^/\\\u0000-\u001f\u007f]{1,160}\.reviewstack$/i.test(input.originalName)) {
      throw new AgentTaskError('INVALID_REQUEST', 'The result filename must end in .reviewstack.')
    }
    if (input.body.byteLength === 0) {
      throw new AgentTaskError('INVALID_REQUEST', 'The result bundle is empty.')
    }
    if (input.body.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
      throw new AgentTaskError('PAYLOAD_TOO_LARGE', 'The result bundle exceeds the upload limit.')
    }
    return this.reserveResultForTask(task, input)
  }

  /** Server-only hosted-agent handoff. The result remains untrusted and uses the same quarantine. */
  async submitHostedResult(input: {
    taskId: string
    idempotencyKey: string
    originalName: string
    body: Buffer
  }) {
    this.assertTaskId(input.taskId)
    const task = this.store.getTask(input.taskId)
    if (!task) throw new AgentTaskError('TASK_NOT_FOUND', 'Agent task not found.')
    if (!/^[^/\\\u0000-\u001f\u007f]{1,160}\.reviewstack$/i.test(input.originalName)) {
      throw new AgentTaskError('INVALID_REQUEST', 'The result filename must end in .reviewstack.')
    }
    if (input.body.byteLength === 0 || input.body.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
      throw new AgentTaskError('PAYLOAD_TOO_LARGE', 'The hosted result bundle has an invalid size.')
    }
    return this.reserveResultForTask(task, input)
  }

  private async reserveResultForTask(
    task: AgentTaskRecord,
    input: {taskId: string; idempotencyKey: string | null; originalName: string; body: Buffer},
  ) {
    const idempotencyKey = requireIdempotencyKey(input.idempotencyKey)
    const bundleSha256 = createHash('sha256').update(input.body).digest('hex')
    const target = targetFor(task)
    const reserved = await this.store.reserveResult({
      taskId: input.taskId,
      idempotencyKey,
      bundleSha256,
      createAttempt: () =>
        this.validation.quarantine({
          taskId: input.taskId,
          binding: {
            owner: target.repository.owner,
            repository: target.repository.name,
            pullRequestNumber: target.pullRequestNumber,
            baseSha: target.baseSha,
            originalHeadSha: target.originalHeadSha,
          },
          body: input.body,
          originalName: input.originalName,
        }),
    })
    return this.attemptDto(input.taskId, reserved.attempt, reserved.created)
  }

  async listStackRevisions(
    authorizationHeader: string | null,
    reviewRoundId: string,
    cursor: string | null = null,
    limit = 25,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AgentTaskError('INVALID_REQUEST', 'The revision page size is invalid.')
    }
    await this.authorization.requireIdentity(authorizationHeader)
    const target = await this.targets.findReviewRound(reviewRoundId)
    if (!target) throw new AgentTaskError('TASK_NOT_FOUND', 'Review Round not found.')
    await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      target.repository,
      'source:read',
    )
    for (const task of this.storeTasksForRound(reviewRoundId)) await this.reconcileTask(task)
    const offset = decodeCursor(cursor)
    const revisions = this.store.listRevisions(reviewRoundId)
    if (offset > revisions.length) {
      throw new AgentTaskError('INVALID_REQUEST', 'The revision cursor is invalid.')
    }
    const page = revisions.slice(offset, offset + limit)
    const nextOffset = offset + page.length
    return {
      items: page.map((revision) => ({
        id: revision.id,
        reviewRoundId: revision.reviewRoundId,
        revisionNumber: revision.revisionNumber,
        state: revision.state,
        generator: revision.generator.name,
        generatorVersion: revision.generator.version,
        title: revision.title,
        createdAt: revision.publishedAt,
        publishedAt: revision.publishedAt,
      })),
      ...(nextOffset < revisions.length ? {nextCursor: encodeCursor(nextOffset)} : {}),
    }
  }

  async activateStack(input: {
    authorizationHeader: string | null
    stackRevisionId: string
    reviewRoundId: string
    expectedActiveVersion: number
    idempotencyKey: string | null
  }) {
    await this.authorization.requireIdentity(input.authorizationHeader)
    const target = await this.targets.findReviewRound(input.reviewRoundId)
    if (!target) throw new AgentTaskError('TASK_NOT_FOUND', 'Review Round not found.')
    const access = await this.authorization.requireRepositoryAccess(
      input.authorizationHeader,
      target.repository,
      'stack:activate',
    )
    if (!(await this.activationAuthorization.canActivate(access.identity, target))) {
      throw new AgentTaskError(
        'REPOSITORY_ACCESS_DENIED',
        'The current user cannot select the Active Stack for this Review Round.',
      )
    }
    const idempotencyKey = requireIdempotencyKey(input.idempotencyKey)
    if (!this.store.getRevision(input.stackRevisionId)) {
      for (const task of this.storeTasksForRound(input.reviewRoundId)) await this.reconcileTask(task)
    }
    const activated = this.store.activate({
      reviewRoundId: input.reviewRoundId,
      stackRevisionId: input.stackRevisionId,
      expectedActiveVersion: input.expectedActiveVersion,
      idempotencyKey,
      selectedBy: access.identity.providerUserId,
    })
    return {
      reviewRoundId: activated.selection.reviewRoundId,
      stackRevisionId: activated.selection.stackRevisionId,
      version: activated.selection.version,
      selectedBy: activated.selection.selectedBy,
      selectedAt: activated.selection.selectedAt,
      changed: activated.changed,
    }
  }

  private async authorizeTask(
    authorizationHeader: string | null,
    taskId: string,
    claimExternal: boolean,
  ) {
    const token = bearerToken(authorizationHeader)
    if (token?.startsWith(AGENT_TASK_TOKEN_PREFIX)) {
      return claimExternal
        ? this.store.claimExternal(taskId, token)
        : this.store.verifyTaskToken(taskId, token)
    }
    await this.authorization.requireIdentity(authorizationHeader)
    const task = this.store.getTask(taskId)
    if (!task) throw new AgentTaskError('TASK_NOT_FOUND', 'Agent task not found.')
    await this.authorization.requireRepositoryAccess(
      authorizationHeader,
      task.envelope.repository,
      'source:read',
    )
    return task
  }

  private async reconcileTask(task: AgentTaskRecord) {
    for (const linked of task.attempts) {
      const attempt = await this.validation.readAttempt(linked.attemptId)
      if (!attempt || attempt.state === linked.state) continue
      const result = attempt.state === 'verified'
        ? await this.validation.readResult(linked.attemptId)
        : null
      this.store.reconcileAttempt(
        task.envelope.taskId,
        linked.attemptId,
        attempt.state,
        result ?? undefined,
        safeDiagnostic(attempt.diagnostic),
      )
    }
  }

  private storeTasksForRound(reviewRoundId: string) {
    return this.store.allTasks().filter((task) => task.envelope.reviewRoundId === reviewRoundId)
  }

  private taskStatusDto(task: AgentTaskRecord) {
    return {
      taskId: task.envelope.taskId,
      capability: task.envelope.capability,
      state: task.state,
      expiresAt: task.envelope.expiresAt,
      ...(task.publishedStackRevisionId
        ? {publishedStackRevisionId: task.publishedStackRevisionId}
        : {}),
      attempts: task.attempts.map((attempt) => this.attemptDto(task.envelope.taskId, attempt)),
    }
  }

  private attemptDto(
    taskId: string,
    attempt: AgentTaskRecord['attempts'][number],
    created?: boolean,
  ) {
    return {
      id: attempt.attemptId,
      taskId,
      state: attempt.state,
      bundleSha256: attempt.bundleSha256,
      submittedAt: attempt.submittedAt,
      ...(attempt.completedAt ? {completedAt: attempt.completedAt} : {}),
      ...(attempt.publishedStackRevisionId
        ? {publishedStackRevisionId: attempt.publishedStackRevisionId}
        : {}),
      ...(attempt.diagnostic ? {diagnostic: safeDiagnostic(attempt.diagnostic)} : {}),
      ...(created === undefined ? {} : {created}),
    }
  }

  private assertTaskId(taskId: string) {
    if (!taskIdPattern.test(taskId)) {
      throw new AgentTaskError('TASK_NOT_FOUND', 'Agent task not found.')
    }
  }
}
