import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {fixtureWorkspace} from '@/fixtures/workspace'
import {isBoundAgentReviewEvidence, type AgentReviewEvidence} from './agent-review-evidence'
import {createValidationAttempt, publishVerifiedAttempt, publishVerifiedAgentReviewEvidence,
  readVerifiedWorkspace, type ValidationAttempt} from './attempt-store'
import type {ReviewStackAgentResult} from './contract'

const result = {protocolVersion: '1.0', taskId: 'task-review',
  generator: {name: 'fixture', version: '1'}, stack: {title: 'Fixture', summary: 'Fixture',
    commits: [{id: fixtureWorkspace.activeStack.commits[0].id, risk: 'medium', patchSha256: 'c'.repeat(64)},
      {id: 'high-risk', risk: 'high', patchSha256: 'd'.repeat(64)}]}} as ReviewStackAgentResult
const attempt: ValidationAttempt = {id: 'a'.repeat(32), state: 'verified', originalName: 'fixture.reviewstack',
  taskId: 'task-review', bundleSha256: 'e'.repeat(64), byteLength: 1,
  createdAt: '2026-10-10T00:00:00.000Z', updatedAt: '2026-10-10T00:00:00.000Z',
  target: {repository: 'octo-labs/checkout-platform', pullRequestNumber: 184,
    baseSha: 'a'.repeat(40), originalHeadSha: 'b'.repeat(40)}}
const evidence: AgentReviewEvidence = {protocolVersion: '1.0', taskId: result.taskId,
  bundleSha256: attempt.bundleSha256, baseSha: attempt.target!.baseSha,
  originalHeadSha: attempt.target!.originalHeadSha, model: 'fixture-review', reviewedAt: attempt.createdAt,
  commits: [{id: result.stack.commits[0].id, patchSha256: 'c'.repeat(64), verdict: 'passed', summary: 'Reviewed patch.'}]}
const roots: string[] = []
afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(roots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})

describe('immutable, SHA-bound agent review evidence', () => {
  it('accepts exact verified evidence', () => expect(isBoundAgentReviewEvidence(evidence, attempt, result)).toBe(true))
  it.each(['taskId', 'bundleSha256', 'baseSha', 'originalHeadSha'] as const)('rejects changed %s', (field) => {
    expect(isBoundAgentReviewEvidence({...evidence, [field]: 'f'.repeat(64)}, attempt, result)).toBe(false)
  })
  it('rejects changed patches, high-risk claims, duplicate IDs and unverified attempts', () => {
    expect(isBoundAgentReviewEvidence({...evidence, commits: [{...evidence.commits[0], patchSha256: 'f'.repeat(64)}]}, attempt, result)).toBe(false)
    expect(isBoundAgentReviewEvidence({...evidence, commits: [...evidence.commits, {
      ...evidence.commits[0], id: 'high-risk', patchSha256: 'd'.repeat(64)}]}, attempt, result)).toBe(false)
    expect(isBoundAgentReviewEvidence({...evidence, commits: [...evidence.commits, evidence.commits[0]]}, attempt, result)).toBe(false)
    expect(isBoundAgentReviewEvidence(evidence, {...attempt, state: 'validating'}, result)).toBe(false)
  })
  it('stores evidence separately without changing source artifact or human approval', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-evidence-test-'))
    roots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const {attempt: stored} = await createValidationAttempt(Buffer.from('fixture'), 'fixture.reviewstack',
      {taskId: result.taskId, target: attempt.target})
    const workspace = structuredClone(fixtureWorkspace)
    workspace.activeStack.commits[0].risk = 'medium'
    workspace.activeStack.commits[0].status = 'needs-senior-review'
    await publishVerifiedAttempt(stored.id, workspace, [], 'a'.repeat(40), result)
    const file = path.join(root, 'reviewstack', 'attempts', stored.id, 'workspace.json')
    const original = await readFile(file, 'utf8')
    const bound = {...evidence, bundleSha256: stored.bundleSha256}
    await publishVerifiedAgentReviewEvidence(stored.id, bound)
    await publishVerifiedAgentReviewEvidence(stored.id, bound)
    const read = await readVerifiedWorkspace(stored.id)
    expect(read?.activeStack.commits[0]).toMatchObject({status: 'needs-senior-review',
      agentReview: {verdict: 'passed', model: 'fixture-review'}})
    expect(await readFile(file, 'utf8')).toBe(original)
    await expect(publishVerifiedAgentReviewEvidence(stored.id, {...bound,
      commits: [{...bound.commits[0], verdict: 'failed'}]})).rejects.toThrow('immutable')
  })
})
