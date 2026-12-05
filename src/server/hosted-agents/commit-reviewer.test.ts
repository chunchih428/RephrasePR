import {createHash} from 'node:crypto'
import {describe, expect, it, vi} from 'vitest'

import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'
import {reviewHostedCommits} from './commit-reviewer'
import type {HostedStackPlanCommit} from './types'

const task: AgentTaskEnvelope = {
  protocolVersion: '1.0', taskId: 'task_ai_review', capability: 'generate_stack',
  repository: {owner: 'octo-labs', name: 'checkout-platform'}, pullRequestNumber: 184,
  reviewRoundId: 'round-review', baseSha: 'a'.repeat(40), originalHeadSha: 'b'.repeat(40),
  classificationPolicyRef: 'https://reviewstack.local/policy',
  schemaReferences: {task: 'https://reviewstack.local/task', result: 'https://reviewstack.local/result',
    manifest: 'https://reviewstack.local/manifest'},
  resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
  expiresAt: '2026-10-10T12:00:00.000Z',
}
function commit(id: string, risk: HostedStackPlanCommit['risk']): HostedStackPlanCommit {
  return {id, risk, title: id, purpose: 'Fixture review', orderingReason: 'Fixture order',
    reviewLevel: risk === 'low' ? 'low' : 'high', classificationReason: 'Fixture classification',
    dependencies: [], reviewQuestions: [], readerGuide: {summary: 'Fixture guide', concepts: []},
    fileGuides: [], confidence: 1, assumptions: [], segments: [id], files: [`${id}.ts`]}
}
const input = {
  task, bundle: Buffer.from('immutable bundle'),
  configuration: {provider: 'gemini' as const, model: 'gemini-3.8-flash',
    apiKey: 'server-only-secret', maxDiffBytes: 1_000_000},
  plan: {title: 'Fixture stack', summary: 'Review tests',
    commits: [commit('low', 'low'), commit('medium', 'medium'), commit('high', 'high')]},
  source: {changedFiles: ['low.ts', 'medium.ts', 'high.ts'], segments: [], unifiedDiff: 'full diff fixture',
    createPatch: (ids: readonly string[]) => Buffer.from(`patch for ${ids.join(',')}`)},
  sleepImpl: async () => {},
}
function interaction(commits: unknown) {
  return new Response(JSON.stringify({status: 'completed',
    steps: [{type: 'model_output', content: [{type: 'text', text: JSON.stringify({commits})}]}]}))
}
const passed = {id: 'low', verdict: 'passed', summary: 'No material concerns.'}
const failed = {id: 'medium', verdict: 'failed', summary: 'Missing edge-case handling.'}

describe('separate hosted commit AI review', () => {
  it('reviews low and medium risk, binds exact patches, and does not check high risk', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(interaction([passed, failed]))
    const evidence = await reviewHostedCommits({...input, fetchImpl})
    expect(evidence).toMatchObject({taskId: task.taskId, baseSha: task.baseSha,
      originalHeadSha: task.originalHeadSha, bundleSha256: createHash('sha256').update(input.bundle).digest('hex'),
      model: input.configuration.model, commits: [passed, failed]})
    expect(evidence.commits[0].patchSha256).toBe(createHash('sha256').update('patch for low').digest('hex'))
    const request = fetchImpl.mock.calls[0][1]
    const body = JSON.parse(request.body)
    expect(body.store).toBe(false)
    expect(body.input).not.toContain(input.configuration.apiKey)
    expect(request.headers['x-goog-api-key']).toBe(input.configuration.apiKey)
    expect(body.input).toContain('independent code reviewer')
    expect(body.input).toContain('full diff fixture')
    expect(body.input).toContain('patch for medium')
    expect(body.input).not.toContain('patch for high')
    expect(JSON.stringify(evidence)).not.toContain(input.configuration.apiKey)
  })

  it.each([
    [passed], [passed, passed], [passed, {...failed, id: 'unknown'}],
    [passed, {...failed, verdict: 'approved'}], [passed, {...failed, summary: ''}],
  ])('fails closed for incomplete or invalid output %#', async (...reviews) => {
    const evidence = await reviewHostedCommits({...input,
      fetchImpl: vi.fn().mockResolvedValue(interaction(reviews))})
    expect(evidence.commits.map((review) => review.verdict)).toEqual(['unavailable', 'unavailable'])
  })

  it('preserves a usable stack with unchecked evidence when the provider fails', async () => {
    const evidence = await reviewHostedCommits({...input,
      fetchImpl: vi.fn().mockResolvedValue(new Response('failure', {status: 503}))})
    expect(evidence.commits.every((review) => review.verdict === 'unavailable')).toBe(true)
  })

  it('does not contact the provider for a high-risk-only stack', async () => {
    const fetchImpl = vi.fn()
    const evidence = await reviewHostedCommits({...input, fetchImpl,
      plan: {...input.plan, commits: [commit('high', 'high')]}})
    expect(evidence.commits).toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
