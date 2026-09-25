import type {AgentTaskTarget} from '@/server/agent-tasks/types'

const registryKey = Symbol.for('review-stack.fixture.dynamic-round-targets')
type RegistryGlobal = typeof globalThis & {[registryKey]?: Map<string, AgentTaskTarget>}

function registry() {
  const root = globalThis as RegistryGlobal
  root[registryKey] ??= new Map<string, AgentTaskTarget>()
  return root[registryKey]
}

export function registerDynamicReviewRound(target: AgentTaskTarget) {
  const immutable = Object.freeze({
    ...target,
    repository: Object.freeze({...target.repository}),
  })
  registry().set(target.reviewRoundId, immutable)
  return immutable
}

export function findDynamicReviewRound(reviewRoundId: string) {
  return registry().get(reviewRoundId) ?? null
}
