import {describe, expect, it} from 'vitest'

import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'
import {validateBundleContract} from '@/server/reviewstack/bundle-validator'
import {buildHostedReviewStackBundle} from './bundle-builder'

const task: AgentTaskEnvelope = {
  protocolVersion: '1.0',
  taskId: 'task_hosted_bundle',
  capability: 'generate_stack',
  repository: {owner: 'octo-labs', name: 'checkout-platform'},
  pullRequestNumber: 184,
  reviewRoundId: 'round-hosted-bundle',
  baseSha: '1'.repeat(40),
  originalHeadSha: '2'.repeat(40),
  classificationPolicyRef: 'https://reviewstack.local/policy',
  schemaReferences: {
    task: 'https://reviewstack.local/task',
    result: 'https://reviewstack.local/result',
    manifest: 'https://reviewstack.local/manifest',
  },
  resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
  expiresAt: '2026-09-26T12:00:00.000Z',
}

describe('hosted Review Stack bundle builder', () => {
  it('derives patches and checksums without trusting Gemini to provide source changes', async () => {
    const bundle = await buildHostedReviewStackBundle({
      task,
      model: 'gemini-3.8-flash',
      plan: {
        title: 'Hosted fixture plan',
        summary: 'One deterministic semantic unit.',
        commits: [{
          id: 'unit-one',
          title: 'Change fixture file',
          purpose: 'Exercise hosted bundle construction.',
          orderingReason: 'This is the only unit.',
          reviewLevel: 'low',
          classificationReason: 'Localized fixture change.',
          risk: 'low',
          dependencies: [],
          reviewQuestions: [],
          readerGuide: {
            summary: 'This small commit changes one example file.',
            concepts: [],
          },
          fileGuides: [{
            path: 'src/example.ts',
            summary: 'Changes the example implementation used to verify deterministic hosted bundle construction.',
            implementationDetails: [{
              subject: 'Example behavior',
              explanation: 'Represents the single changed implementation unit whose patch is derived by the trusted server.',
            }],
            reviewFocus: ['Confirm the example still has one clear responsibility.'],
          }],
          confidence: 0.95,
          assumptions: [],
          segments: ['segment-0001'],
          files: ['src/example.ts'],
        }],
      },
      source: {
        changedFiles: ['src/example.ts'],
        segments: [{
          id: 'segment-0001',
          path: 'src/example.ts',
          location: 'example change',
          additions: 1,
          deletions: 0,
        }],
        unifiedDiff: 'not used by the builder',
        createPatch(segmentIds) {
          expect(segmentIds).toEqual(['segment-0001'])
          return Buffer.from('diff --git a/src/example.ts b/src/example.ts\n')
        },
      },
    })

    const validated = await validateBundleContract(bundle, {
      owner: 'octo-labs',
      repository: 'checkout-platform',
      pullRequestNumber: 184,
      baseSha: task.baseSha,
      originalHeadSha: task.originalHeadSha,
    }, task.taskId)
    expect(validated.result.generator).toEqual({
      name: 'Gemini Hosted Agent',
      version: 'gemini-3.8-flash',
    })
    expect(validated.result.stack.commits[0]).toMatchObject({
      patchPath: 'commits/001.patch',
      patchSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      readerGuide: {summary: 'This small commit changes one example file.'},
      fileGuides: [{path: 'src/example.ts'}],
    })
  })
})
