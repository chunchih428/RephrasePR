import {describe, expect, it} from 'vitest'

import {getFixtureReviewRoutingRuntime} from './fixture-runtime'

describe('local review routing runtime', () => {
  it('keeps local review authorization available when PR discovery uses database mode', () => {
    const runtime = getFixtureReviewRoutingRuntime({
      NODE_ENV: 'development',
      REVIEW_STACK_DEPLOYMENT_TIER: 'local',
      REVIEW_STACK_GITHUB_MODE: 'database',
      REVIEW_STACK_REVIEW_MODE: 'fixture',
    })

    expect(runtime?.authorization).toBeDefined()
  })

  it('fails closed outside the local fixture review tier', () => {
    expect(getFixtureReviewRoutingRuntime({
      NODE_ENV: 'production',
      REVIEW_STACK_DEPLOYMENT_TIER: 'production',
      REVIEW_STACK_REVIEW_MODE: 'fixture',
    })).toBeNull()
  })
})
