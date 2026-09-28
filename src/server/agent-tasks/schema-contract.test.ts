import Ajv2020 from 'ajv/dist/2020.js'
import {describe, expect, it} from 'vitest'

import activateRequestSchema from '../../../schemas/agent/v1/activate-stack-request.schema.json'
import activateResponseSchema from '../../../schemas/agent/v1/activate-stack-response.schema.json'
import createTaskSchema from '../../../schemas/agent/v1/create-task-request.schema.json'
import openapi from '../../../schemas/agent/v1/openapi.json'
import problemSchema from '../../../schemas/agent/v1/problem.schema.json'
import resultAttemptSchema from '../../../schemas/agent/v1/result-attempt.schema.json'
import revisionListSchema from '../../../schemas/agent/v1/stack-revision-list.schema.json'
import taskStatusSchema from '../../../schemas/agent/v1/task-status.schema.json'
import taskSchema from '../../../schemas/agent/v1/task.schema.json'
import {FixtureGitHubIdentityAdapter, FixtureRepositoryAuthorizationAdapter} from '@/server/auth/fixture-auth'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import type {ValidationAttempt} from '@/server/reviewstack/attempt-store'
import type {ReviewStackAgentResult} from '@/server/reviewstack/contract'
import {InMemoryAgentTaskStore} from './in-memory-store'
import type {AgentResultValidationPort} from './ports'
import {AgentTaskService} from './service'

const schemas = [
  activateRequestSchema,
  activateResponseSchema,
  createTaskSchema,
  problemSchema,
  resultAttemptSchema,
  revisionListSchema,
  taskStatusSchema,
  taskSchema,
] as const

function contractValidators() {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    formats: {uri: true, 'date-time': true},
  })
  for (const schema of schemas) ajv.addSchema(schema)
  return {
    task: ajv.getSchema(taskSchema.$id)!,
    status: ajv.getSchema(taskStatusSchema.$id)!,
    attempt: ajv.getSchema(resultAttemptSchema.$id)!,
    revisions: ajv.getSchema(revisionListSchema.$id)!,
    activation: ajv.getSchema(activateResponseSchema.$id)!,
  }
}

function runtimeFixture() {
  const now = () => new Date('2026-09-21T12:00:00.000Z')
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
    reviewRoundId: 'round-contract',
    baseSha: '1'.repeat(40),
    originalHeadSha: '2'.repeat(40),
  }
  const attempts = new Map<string, ValidationAttempt>()
  const results = new Map<string, ReviewStackAgentResult>()
  const validation: AgentResultValidationPort = {
    async quarantine(input) {
      const attemptId = 'a'.repeat(32)
      attempts.set(attemptId, {
        id: attemptId,
        state: 'quarantined',
        originalName: input.originalName,
        bundleSha256: 'f'.repeat(64),
        byteLength: input.body.byteLength,
        createdAt: now().toISOString(),
        updatedAt: now().toISOString(),
        taskId: input.taskId,
      })
      return {attemptId, created: true}
    },
    async readAttempt(id) { return attempts.get(id) ?? null },
    async readResult(id) { return results.get(id) ?? null },
  }
  const identity = new FixtureGitHubIdentityAdapter([{
    token: 'session-token',
    identity: {provider: 'github', providerUserId: 'user-1', login: 'reviewer'},
  }])
  const access = new FixtureRepositoryAuthorizationAdapter(
    [{providerUserId: 'user-1', repository}],
    now,
  )
  let nextId = 0
  const service = new AgentTaskService(
    new RepositoryAuthorizationService(identity, access, now),
    {async findReviewRound(id) { return id === target.reviewRoundId ? target : null }},
    {async canActivate() { return true }},
    validation,
    new InMemoryAgentTaskStore(
      now,
      () => `00000000-0000-0000-0000-${String(++nextId).padStart(12, '0')}`,
      'contract-secret',
    ),
    now,
  )
  return {service, target, attempts, results}
}

function resolvePointer(root: unknown, pointer: string) {
  return pointer.slice(2).split('/').reduce<unknown>((value, part) => {
    if (typeof value !== 'object' || value === null) return undefined
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
    return (value as Record<string, unknown>)[key]
  }, root)
}

describe('agent v1 machine contract', () => {
  it('compiles every JSON Schema and resolves every OpenAPI reference', () => {
    const ajv = new Ajv2020({strict: true, formats: {uri: true, 'date-time': true}})
    expect(() => schemas.forEach((schema) => ajv.addSchema(schema))).not.toThrow()
    for (const schema of schemas) expect(ajv.getSchema(schema.$id)).toBeTypeOf('function')

    const schemaNames = new Set(schemas.map((schema) => schema.$id.split('/').at(-1)))
    const refs: string[] = []
    const visit = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(visit)
      else if (typeof value === 'object' && value !== null) {
        for (const [key, child] of Object.entries(value)) {
          if (key === '$ref' && typeof child === 'string') refs.push(child)
          else visit(child)
        }
      }
    }
    visit(openapi)
    for (const ref of refs) {
      if (ref.startsWith('#/')) expect(resolvePointer(openapi, ref)).toBeDefined()
      else expect(schemaNames).toContain(ref.replace('./', ''))
    }
    expect(Object.keys(openapi.paths).sort()).toEqual([
      '/api/agent-tasks/{taskId}',
      '/api/agent-tasks/{taskId}/bundle',
      '/api/agent-tasks/{taskId}/results',
      '/api/rounds/{roundId}/active-stack',
      '/api/rounds/{roundId}/agent-tasks',
      '/api/rounds/{roundId}/stack-revisions',
    ])
    expect(openapi.paths['/api/agent-tasks/{taskId}/results'].post.requestBody.content)
      .toHaveProperty('application/zip')
  })

  it('validates runtime task, status, result, revision, and activation DTOs', async () => {
    const validate = contractValidators()
    const {service, target, attempts, results} = runtimeFixture()
    const issued = await service.createTask(
      'Bearer session-token',
      target.reviewRoundId,
      'contract-issue-0001',
    )
    expect(validate.task(issued.task.envelope), validate.task.errors?.[0]?.message).toBe(true)

    const taskId = issued.task.envelope.taskId
    const submitted = await service.submitResult({
      authorizationHeader: `Bearer ${issued.taskToken}`,
      taskId,
      idempotencyKey: 'contract-result-001',
      originalName: 'result.reviewstack',
      body: Buffer.from('fixture'),
    })
    const attemptDto = {
      id: submitted.id,
      taskId: submitted.taskId,
      state: submitted.state,
      bundleSha256: submitted.bundleSha256,
      submittedAt: submitted.submittedAt,
    }
    expect(validate.attempt(attemptDto), validate.attempt.errors?.[0]?.message).toBe(true)
    expect(validate.status(
      await service.getTaskStatus(`Bearer ${issued.taskToken}`, taskId),
    ), validate.status.errors?.[0]?.message).toBe(true)

    const attempt = attempts.get(submitted.id)!
    attempts.set(submitted.id, {...attempt, state: 'verified'})
    results.set(submitted.id, {
      protocolVersion: '1.0',
      taskId,
      generator: {name: 'contract producer', version: '1.0.0'},
      stack: {
        title: 'Contract stack',
        summary: 'Schema contract fixture.',
        commits: [{
          id: 'unit',
          sequence: 1,
          title: 'Unit',
          purpose: 'Verify DTOs.',
          orderingReason: 'First.',
          reviewLevel: 'low',
          classificationReason: 'Mechanical.',
          risk: 'low',
          dependencies: [],
          patchPath: 'commits/001.patch',
          patchSha256: 'f'.repeat(64),
          reviewQuestions: [],
          readerGuide: {summary: 'This unit verifies the public task DTOs.', concepts: []},
          fileGuides: [{
            path: 'src/unit.ts',
            summary: 'Defines the public task data used by the schema contract fixture.',
            implementationDetails: [{
              subject: 'Task contract fixture',
              explanation: 'Provides a deterministic task shape so schema validation can verify every public field.',
            }],
            reviewFocus: [],
          }],
          confidence: 1,
          assumptions: [],
        }],
      },
    })
    const revisions = await service.listStackRevisions(
      'Bearer session-token',
      target.reviewRoundId,
    )
    expect(validate.revisions(revisions), validate.revisions.errors?.[0]?.message).toBe(true)
    const activated = await service.activateStack({
      authorizationHeader: 'Bearer session-token',
      reviewRoundId: target.reviewRoundId,
      stackRevisionId: submitted.id,
      expectedActiveVersion: 0,
      idempotencyKey: 'contract-activate-01',
    })
    const activationDto = {
      reviewRoundId: activated.reviewRoundId,
      stackRevisionId: activated.stackRevisionId,
      version: activated.version,
      selectedAt: activated.selectedAt,
    }
    expect(validate.activation(activationDto), validate.activation.errors?.[0]?.message).toBe(true)
  })
})
