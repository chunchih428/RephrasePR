import Ajv from 'ajv'

import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'
import type {ReviewStackAgentResult} from './contract'
import type {ValidationAttempt} from './attempt-store'

export interface AgentReviewEvidence {
  protocolVersion: '1.0'
  taskId: string
  bundleSha256: string
  baseSha: string
  originalHeadSha: string
  model: string
  reviewedAt: string
  commits: Array<{
    id: string
    patchSha256: string
    verdict: 'passed' | 'failed' | 'unavailable'
    summary: string
  }>
}

const sha = {type: 'string', pattern: '^[a-f0-9]{64}$'}
const validate = new Ajv().compile({
  type: 'object', additionalProperties: false,
  required: ['protocolVersion', 'taskId', 'bundleSha256', 'baseSha', 'originalHeadSha', 'model', 'reviewedAt', 'commits'],
  properties: {
    protocolVersion: {const: '1.0'}, taskId: {type: 'string', minLength: 1, maxLength: 128},
    bundleSha256: sha,
    baseSha: {type: 'string', pattern: '^[a-f0-9]{40}$'},
    originalHeadSha: {type: 'string', pattern: '^[a-f0-9]{40}$'},
    model: {type: 'string', minLength: 1, maxLength: 200},
    reviewedAt: {type: 'string', maxLength: 40},
    commits: {type: 'array', maxItems: 32, items: {
      type: 'object', additionalProperties: false,
      required: ['id', 'patchSha256', 'verdict', 'summary'],
      properties: {
        id: {type: 'string', minLength: 1, maxLength: 128}, patchSha256: sha,
        verdict: {enum: ['passed', 'failed', 'unavailable']},
        summary: {type: 'string', minLength: 1, maxLength: 2000},
      },
    }},
  },
})

/** Fail closed: a provider claim is never reusable across tasks, patches or SHA pairs. */
export function isBoundAgentReviewEvidence(
  value: unknown,
  attempt: ValidationAttempt,
  result: ReviewStackAgentResult,
): value is AgentReviewEvidence {
  if (!validate(value)) return false
  const evidence = value as AgentReviewEvidence
  const target = attempt.target
  if (!target || attempt.state !== 'verified' || !Number.isFinite(Date.parse(evidence.reviewedAt)) ||
    evidence.taskId !== attempt.taskId || evidence.taskId !== result.taskId ||
    evidence.bundleSha256 !== attempt.bundleSha256 || evidence.baseSha !== target.baseSha ||
    evidence.originalHeadSha !== target.originalHeadSha) return false
  const eligible = result.stack.commits.filter((commit) => commit.risk !== 'high')
  const ids = new Set(evidence.commits.map((commit) => commit.id))
  return ids.size === evidence.commits.length && evidence.commits.length === eligible.length &&
    eligible.every((commit) => evidence.commits.some((entry) =>
      entry.id === commit.id && entry.patchSha256 === commit.patchSha256))
}

export function evidenceBinding(task: AgentTaskEnvelope, bundleSha256: string) {
  return {protocolVersion: '1.0' as const, taskId: task.taskId, bundleSha256,
    baseSha: task.baseSha, originalHeadSha: task.originalHeadSha}
}
