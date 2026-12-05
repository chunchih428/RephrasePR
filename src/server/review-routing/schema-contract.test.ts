import Ajv2020 from 'ajv/dist/2020.js'
import {describe, expect, it} from 'vitest'

import agentCheckResponseSchema from '../../../schemas/review-routing/v1/agent-check-response.schema.json'
import agentProfilesResponseSchema from '../../../schemas/review-routing/v1/agent-profiles-response.schema.json'
import classificationOverrideCommandSchema from '../../../schemas/review-routing/v1/classification-override-command.schema.json'
import classificationOverrideResponseSchema from '../../../schemas/review-routing/v1/classification-override-response.schema.json'
import createAgentCheckTaskCommandSchema from '../../../schemas/review-routing/v1/create-agent-check-task-command.schema.json'
import humanReviewCommandSchema from '../../../schemas/review-routing/v1/human-review-command.schema.json'
import humanReviewResponseSchema from '../../../schemas/review-routing/v1/human-review-response.schema.json'
import lowLevelCheckResultSchema from '../../../schemas/review-routing/v1/low-level-check-result.schema.json'
import lowLevelCheckTaskSchema from '../../../schemas/review-routing/v1/low-level-check-task.schema.json'
import openapi from '../../../schemas/review-routing/v1/openapi.json'
import problemSchema from '../../../schemas/review-routing/v1/problem.schema.json'
import targetSchema from '../../../schemas/review-routing/v1/target.schema.json'
import workspaceRoutingResponseSchema from '../../../schemas/review-routing/v1/workspace-routing-response.schema.json'

const schemas = [
  agentCheckResponseSchema,
  agentProfilesResponseSchema,
  classificationOverrideCommandSchema,
  classificationOverrideResponseSchema,
  createAgentCheckTaskCommandSchema,
  humanReviewCommandSchema,
  humanReviewResponseSchema,
  lowLevelCheckResultSchema,
  lowLevelCheckTaskSchema,
  problemSchema,
  targetSchema,
  workspaceRoutingResponseSchema,
] as const

function validator() {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    formats: {uri: true, 'date-time': true},
  })
  for (const schema of schemas) ajv.addSchema(schema)
  return ajv
}

function resolvePointer(root: unknown, pointer: string) {
  return pointer.slice(2).split('/').reduce<unknown>((value, part) => {
    if (typeof value !== 'object' || value === null) return undefined
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
    return (value as Record<string, unknown>)[key]
  }, root)
}

describe('review routing v1 machine contract', () => {
  it('requires human completion for overall readiness while preserving independent Senior and Agent counts', () => {
    const validate = validator().getSchema(workspaceRoutingResponseSchema.$id)!
    const value = {
      reviewRound: {repository: {owner: 'octo-labs', name: 'checkout-platform'}, pullRequestNumber: 184,
        id: 'round-1', baseSha: 'a'.repeat(40), originalHeadSha: 'b'.repeat(40), state: 'current'},
      activeStack: {stackRevisionId: 'stack-1', version: 1}, items: [],
      progress: {human: {completed: 1, required: 1, complete: true},
        senior: {completed: 0, required: 0, complete: true}, seniorCompletionLabel: 'Senior scope complete',
        agent: {completed: 0, required: 1, complete: false}, humanEscalation: {outstanding: 0}, overallReady: true},
    }
    expect(validate(value), JSON.stringify(validate.errors)).toBe(true)
    const incomplete = {...value, progress: {...value.progress, human: {completed: 0, required: 1, complete: false}}}
    expect(validate(incomplete)).toBe(false)
    expect(validate({...incomplete, progress: {...incomplete.progress, overallReady: false}})).toBe(true)
    expect(validate({...value, progress: {...value.progress, human: {completed: 0, required: 0, complete: true}}})).toBe(false)
  })

  it('compiles every strict schema and resolves every OpenAPI reference', () => {
    const ajv = validator()
    for (const schema of schemas) {
      expect(ajv.getSchema(schema.$id), schema.$id).toBeTypeOf('function')
    }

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
      if (ref.startsWith('#/')) expect(resolvePointer(openapi, ref), ref).toBeDefined()
      else expect(schemaNames, ref).toContain(ref.replace('./', ''))
    }

    expect(openapi.paths['/api/reframed-commits/{reframedCommitId}/human-review'].post.parameters)
      .toEqual(expect.arrayContaining([
        expect.objectContaining({$ref: '#/components/parameters/IdempotencyKey'}),
        expect.objectContaining({$ref: '#/components/parameters/IfMatch'}),
      ]))
    expect(openapi.paths['/api/reframed-commits/{reframedCommitId}/human-review'].post.responses)
      .toHaveProperty('412')
    for (const [path, item] of Object.entries(openapi.paths)) {
      for (const operation of Object.values(item)) {
        const status = (operation as {'x-implementation-status'?: string})['x-implementation-status']
        expect(status, path).toMatch(/^(planned|implemented-fixture-boundary)$/)
        if (status === 'implemented-fixture-boundary') {
          expect(path).toBe('/api/reframed-commits/{reframedCommitId}/human-review')
        }
      }
    }
  })

  it('keeps an Agent Check pass structurally separate from human approval', () => {
    const ajv = validator()
    const validate = ajv.getSchema(lowLevelCheckResultSchema.$id)!
    const target = {
      repository: {owner: 'octo-labs', name: 'checkout-platform'},
      pullRequestNumber: 184,
      reviewRoundId: 'round-1',
      baseSha: 'a'.repeat(40),
      originalHeadSha: 'b'.repeat(40),
      stackRevisionId: 'stack-1',
      reframedCommitId: 'commit-1',
    }
    const result = {
      protocolVersion: '1.0',
      taskId: 'task-1',
      capability: 'check_low_level_commit',
      target,
      agent: {name: 'Own agent', version: '1.0.0'},
      verdict: 'passed',
      checks: [{name: 'call sites', outcome: 'passed', summary: 'All call sites matched.', evidenceIds: []}],
      evidence: [],
      deviations: [],
      tools: [],
      confidence: 0.98,
      assumptions: [],
      completedAt: '2026-09-23T02:00:00.000Z',
    }

    expect(validate(result), JSON.stringify(validate.errors)).toBe(true)
    expect(validate({...result, humanApproval: 'approved'})).toBe(false)
  })
})
