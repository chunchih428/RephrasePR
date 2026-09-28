import {describe, expect, it} from 'vitest'

import {FixtureGitHubIdentityAdapter, FixtureRepositoryAuthorizationAdapter} from '@/server/auth/fixture-auth'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import type {ValidationAttempt} from '@/server/reviewstack/attempt-store'
import type {ReviewStackAgentResult} from '@/server/reviewstack/contract'
import {AgentTaskError} from './errors'
import {InMemoryAgentTaskStore} from './in-memory-store'
import type {AgentResultValidationPort, AgentTaskTargetPort} from './ports'
import {AgentTaskService} from './service'

const timestamp = '2026-09-21T12:00:00.000Z'
const sessionToken = 'fixture-session'
const repository = {
  githubRepositoryId: '42',
  installationId: '9',
  owner: 'octo-labs',
  name: 'checkout-platform',
  visibility: 'private' as const,
}
const target = {
  repository: {owner: repository.owner, name: repository.name},
  pullRequestNumber: 184,
  reviewRoundId: 'round-fixture',
  baseSha: '1'.repeat(40),
  originalHeadSha: '2'.repeat(40),
}

class ValidationFixture implements AgentResultValidationPort {
  attempts = new Map<string, ValidationAttempt>()
  results = new Map<string, ReviewStackAgentResult>()
  next = 1

  async quarantine(input: Parameters<AgentResultValidationPort['quarantine']>[0]) {
    const attemptId = String(this.next++).padStart(32, 'a')
    this.attempts.set(attemptId, {
      id: attemptId,
      state: 'quarantined',
      originalName: input.originalName,
      bundleSha256: 'f'.repeat(64),
      byteLength: input.body.byteLength,
      createdAt: timestamp,
      updatedAt: timestamp,
      taskId: input.taskId,
    })
    return {attemptId, created: true}
  }

  async readAttempt(attemptId: string) {
    return this.attempts.get(attemptId) ?? null
  }

  async readResult(attemptId: string) {
    return this.results.get(attemptId) ?? null
  }
}

function createService() {
  let current = new Date(timestamp)
  const now = () => current
  const identity = new FixtureGitHubIdentityAdapter([
    {
      token: sessionToken,
      identity: {provider: 'github', providerUserId: 'user-1', login: 'reviewer'},
    },
  ])
  const access = new FixtureRepositoryAuthorizationAdapter(
    [{providerUserId: 'user-1', repository}],
    now,
  )
  const authorization = new RepositoryAuthorizationService(identity, access, now)
  const targets: AgentTaskTargetPort = {
    async findReviewRound(reviewRoundId) {
      return reviewRoundId === target.reviewRoundId ? target : null
    },
  }
  const validation = new ValidationFixture()
  let nextId = 0
  const store = new InMemoryAgentTaskStore(
    now,
    () => `00000000-0000-0000-0000-${String(++nextId).padStart(12, '0')}`,
    'test-secret',
  )
  return {
    service: new AgentTaskService(
      authorization,
      targets,
      {async canActivate() { return true }},
      validation,
      store,
      now,
    ),
    validation,
    advance(milliseconds: number) {
      current = new Date(current.getTime() + milliseconds)
    },
  }
}

async function issueTask(service: AgentTaskService, key = 'issue-key-00000001') {
  return service.createTask(`Bearer ${sessionToken}`, target.reviewRoundId, key, 60)
}

function verifiedResult(taskId: string): ReviewStackAgentResult {
  return {
    protocolVersion: '1.0',
    taskId,
    generator: {name: 'fixture producer A', version: '1.0.0'},
    stack: {
      title: 'Fixture stack',
      summary: 'Verified by the shared validator.',
      commits: [{
        id: 'boundary',
        sequence: 1,
        title: 'Boundary',
        purpose: 'Define the boundary.',
        orderingReason: 'First.',
        reviewLevel: 'high',
        classificationReason: 'Architectural.',
        risk: 'high',
        dependencies: [],
        patchPath: 'commits/001.patch',
        patchSha256: 'f'.repeat(64),
        reviewQuestions: ['Is the boundary stable?'],
        readerGuide: {
          summary: 'This commit defines where two parts of the system communicate.',
          concepts: [{term: 'boundary', explanation: 'A stable interface between system parts.'}],
        },
        fileGuides: [{
          path: 'src/boundary.ts',
          summary: 'Defines the stable interface between the two system parts exercised by this fixture.',
          implementationDetails: [{
            subject: 'Boundary interface',
            explanation: 'Restricts communication to the operation required by the caller and hides implementation details.',
          }],
          reviewFocus: ['Check that the interface stays focused.'],
        }],
        confidence: 0.9,
        assumptions: [],
      }],
    },
  }
}

describe('AgentTaskService', () => {
  it('issues the flat credential-free task idempotently and separates its scoped token', async () => {
    const {service, advance} = createService()
    const first = await issueTask(service)
    advance(1_000)
    const replay = await issueTask(service)

    expect(first.created).toBe(true)
    expect(replay.created).toBe(false)
    expect(replay.taskToken).toBe(first.taskToken)
    expect(first.task.envelope).toMatchObject({
      capability: 'generate_stack',
      repository: target.repository,
      reviewRoundId: target.reviewRoundId,
      resultArchive: {mediaType: 'application/zip'},
    })
    expect(JSON.stringify(first.task.envelope)).not.toContain(first.taskToken)

    const pulled = await service.pullTask(
      `Bearer ${first.taskToken}`,
      first.task.envelope.taskId,
    )
    expect(pulled).toEqual(first.task.envelope)
    const status = await service.getTaskStatus(
      `Bearer ${first.taskToken}`,
      first.task.envelope.taskId,
    )
    expect(status.state).toBe('processing')
  })

  it('does not reveal task existence or permit one task token to read another task', async () => {
    const {service} = createService()
    const first = await issueTask(service)
    const second = await issueTask(service, 'issue-key-00000002')

    await expect(service.getTaskStatus(null, second.task.envelope.taskId)).rejects.toMatchObject({
      code: 'AUTHENTICATION_REQUIRED',
    })
    await expect(
      service.getTaskStatus(`Bearer ${first.taskToken}`, second.task.envelope.taskId),
    ).rejects.toMatchObject({code: 'AUTHENTICATION_REQUIRED'})
  })

  it('keeps an invalid attempt as safe history and reopens the task for a repaired result', async () => {
    const {service, validation} = createService()
    const issued = await issueTask(service)
    const taskId = issued.task.envelope.taskId
    const first = await service.submitResult({
      authorizationHeader: `Bearer ${issued.taskToken}`,
      taskId,
      idempotencyKey: 'result-key-0000001',
      originalName: 'result.reviewstack',
      body: Buffer.from('first'),
    })
    const attempt = validation.attempts.get(first.id)!
    validation.attempts.set(first.id, {
      ...attempt,
      state: 'invalid',
      diagnostic: {
        code: 'SCHEMA_INVALID',
        message: 'x'.repeat(2_000),
        details: {member: 'agent-result.json', source: 'y'.repeat(500)},
      },
    })

    const status = await service.getTaskStatus(`Bearer ${issued.taskToken}`, taskId)
    expect(status.state).toBe('open')
    expect(status.attempts[0]).toMatchObject({state: 'invalid'})
    expect(status.attempts[0]?.diagnostic?.message).toHaveLength(1_000)
    expect(status.attempts[0]?.diagnostic?.details?.source).toHaveLength(200)

    await expect(service.submitResult({
      authorizationHeader: `Bearer ${issued.taskToken}`,
      taskId,
      idempotencyKey: 'result-key-0000002',
      originalName: 'repair.reviewstack',
      body: Buffer.from('repaired'),
    })).resolves.toMatchObject({state: 'quarantined'})
  })

  it('returns an exact replay after success and rejects every different subsequent result', async () => {
    const {service, validation} = createService()
    const issued = await issueTask(service)
    const taskId = issued.task.envelope.taskId
    const input = {
      authorizationHeader: `Bearer ${issued.taskToken}`,
      taskId,
      idempotencyKey: 'result-key-0000001',
      originalName: 'result.reviewstack',
      body: Buffer.from('bundle'),
    }
    const submitted = await service.submitResult(input)
    const attempt = validation.attempts.get(submitted.id)!
    validation.attempts.set(submitted.id, {...attempt, state: 'verified'})
    validation.results.set(submitted.id, verifiedResult(taskId))

    const status = await service.getTaskStatus(`Bearer ${issued.taskToken}`, taskId)
    expect(status).toMatchObject({state: 'succeeded', publishedStackRevisionId: submitted.id})
    await expect(service.submitResult(input)).resolves.toMatchObject({id: submitted.id, created: false})
    await expect(service.submitResult({...input, body: Buffer.from('different')}))
      .rejects.toMatchObject({code: 'IDEMPOTENCY_CONFLICT'})
    await expect(service.submitResult({...input, idempotencyKey: 'result-key-0000002'}))
      .rejects.toMatchObject({code: 'TASK_ALREADY_SUCCEEDED'})
  })

  it('publishes one revision and protects activation with version CAS and idempotency', async () => {
    const {service, validation} = createService()
    const issued = await issueTask(service)
    const taskId = issued.task.envelope.taskId
    const submitted = await service.submitResult({
      authorizationHeader: `Bearer ${issued.taskToken}`,
      taskId,
      idempotencyKey: 'result-key-0000001',
      originalName: 'result.reviewstack',
      body: Buffer.from('bundle'),
    })
    const attempt = validation.attempts.get(submitted.id)!
    validation.attempts.set(submitted.id, {...attempt, state: 'verified'})
    validation.results.set(submitted.id, verifiedResult(taskId))

    const revisions = await service.listStackRevisions(
      `Bearer ${sessionToken}`,
      target.reviewRoundId,
    )
    expect(revisions.items).toHaveLength(1)
    const activation = {
      authorizationHeader: `Bearer ${sessionToken}`,
      stackRevisionId: submitted.id,
      reviewRoundId: target.reviewRoundId,
      expectedActiveVersion: 0,
      idempotencyKey: 'activate-key-00001',
    }
    await expect(service.activateStack(activation)).resolves.toMatchObject({version: 1, changed: true})
    await expect(service.activateStack(activation)).resolves.toMatchObject({version: 1, changed: false})
    await expect(service.activateStack({...activation, idempotencyKey: 'activate-key-00002'}))
      .rejects.toMatchObject({code: 'ACTIVATION_CONFLICT'})
  })

  it('uses stable typed errors for invalid keys and expired task credentials', async () => {
    const {service, advance} = createService()
    await expect(
      service.createTask(`Bearer ${sessionToken}`, target.reviewRoundId, 'short'),
    ).rejects.toBeInstanceOf(AgentTaskError)
    const issued = await issueTask(service)
    advance(61 * 60_000)
    await expect(
      service.pullTask(`Bearer ${issued.taskToken}`, issued.task.envelope.taskId),
    ).rejects.toMatchObject({code: 'TASK_EXPIRED'})
  })
})
