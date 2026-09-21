import Ajv2020 from 'ajv/dist/2020.js'
import {describe, expect, it} from 'vitest'

import importRequestSchema from '../../../schemas/github/v1/import-pull-request-request.schema.json'
import importResponseSchema from '../../../schemas/github/v1/import-pull-request-response.schema.json'
import normalizedWebhookSchema from '../../../schemas/github/v1/normalized-pull-request-webhook.schema.json'
import openApi from '../../../schemas/github/v1/openapi.json'
import problemSchema from '../../../schemas/github/v1/problem.schema.json'
import pullRequestListSchema from '../../../schemas/github/v1/pull-request-list-response.schema.json'
import pullRequestSchema from '../../../schemas/github/v1/pull-request.dto.schema.json'
import repositoryListSchema from '../../../schemas/github/v1/repository-list-response.schema.json'
import repositorySchema from '../../../schemas/github/v1/repository.dto.schema.json'
import reviewRoundSchema from '../../../schemas/github/v1/review-round.dto.schema.json'
import webhookAcceptedSchema from '../../../schemas/github/v1/webhook-accepted-response.schema.json'
import {importResultDto} from './dto'
import {githubBoundaryErrorCodes} from './errors'
import {FIXTURE_SESSION_TOKEN, fixturePullRequest, fixtureRepository} from './fixture/fixture-data'
import {createFixtureGitHubRuntime} from './fixture/fixture-runtime'

const schemas = [
  importRequestSchema,
  importResponseSchema,
  normalizedWebhookSchema,
  problemSchema,
  pullRequestListSchema,
  pullRequestSchema,
  repositoryListSchema,
  repositorySchema,
  reviewRoundSchema,
  webhookAcceptedSchema,
]

function createValidator() {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    formats: {'date-time': true},
  })
  for (const schema of schemas) ajv.addSchema(schema)
  return ajv
}

describe('GitHub API schemas', () => {
  it('compiles every strict JSON schema and validates the emitted import DTO', async () => {
    const ajv = createValidator()
    const runtime = createFixtureGitHubRuntime(() => new Date('2026-09-21T07:00:00.000Z'))
    const result = await runtime.imports.importPullRequest(`Bearer ${FIXTURE_SESSION_TOKEN}`, {
      owner: fixtureRepository.owner,
      name: fixtureRepository.name,
      pullRequestNumber: fixturePullRequest.number,
    })
    const dto = importResultDto(result)
    const validate = ajv.getSchema(importResponseSchema.$id)

    for (const schema of schemas) {
      expect(ajv.getSchema(schema.$id), schema.$id).toBeTypeOf('function')
    }
    expect(validate).toBeTypeOf('function')
    expect(validate!(dto), JSON.stringify(validate!.errors)).toBe(true)
    expect(dto.repository).not.toHaveProperty('installationId')
  })

  it('keeps documented problem codes synchronized with implementation codes', () => {
    const documentedCodes = (
      problemSchema.properties.error.properties.code as {enum: string[]}
    ).enum

    expect(documentedCodes.sort()).toEqual([...githubBoundaryErrorCodes, 'INTERNAL_ERROR'].sort())
  })

  it('documents only the implemented read-only and webhook routes', () => {
    expect(Object.keys(openApi.paths).sort()).toEqual(
      [
        '/api/github/import-pr',
        '/api/github/repositories',
        '/api/github/repositories/{owner}/{repository}/pull-requests',
        '/api/webhooks/github',
      ].sort(),
    )
    expect(JSON.stringify(openApi)).not.toMatch(/updateRef|createRef|mergePullRequest|contents:write/i)
  })

  it('allows dot-prefixed GitHub repository names while rejecting traversal aliases', () => {
    const ajv = createValidator()
    const validate = ajv.getSchema(importRequestSchema.$id)!

    expect(validate({owner: 'octo-org', repository: '.github', pullRequestNumber: 1})).toBe(true)
    expect(validate({owner: 'octo-org', repository: '..', pullRequestNumber: 1})).toBe(false)
  })
})
