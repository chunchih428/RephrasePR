import {describe, expect, it} from 'vitest'

import {getRuntimeReadiness} from './runtime-readiness'

describe('runtime readiness guard', () => {
  it.each(['local', 'preview'] as const)('allows the %s fixture environment', (tier) => {
    expect(getRuntimeReadiness({REVIEW_STACK_DEPLOYMENT_TIER: tier})).toEqual({
      tier,
      ready: true,
      code: 'READY',
    })
  })

  it.each(['staging', 'production'] as const)(
    'fails closed for %s until release blockers are implemented',
    (tier) => {
      expect(getRuntimeReadiness({REVIEW_STACK_DEPLOYMENT_TIER: tier})).toEqual({
        tier,
        ready: false,
        code: 'RELEASE_GATE_INCOMPLETE',
      })
    },
  )

  it('fails closed for an unknown deployment tier', () => {
    expect(getRuntimeReadiness({REVIEW_STACK_DEPLOYMENT_TIER: 'prod'}).ready).toBe(false)
  })
})
