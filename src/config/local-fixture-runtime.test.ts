import {describe, expect, it} from 'vitest'
import {allowsLocalFixtureRuntime} from './local-fixture-runtime'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {getFixtureReviewRoutingRuntime} from '@/server/review-routing/fixture-runtime'

const local = {NODE_ENV: 'production', REVIEW_STACK_DEPLOYMENT_TIER: 'local',
  REVIEW_STACK_LOCAL_ONLY: '1', REVIEW_STACK_APP_ORIGIN: 'http://localhost:3000'} as const

describe('compiled loopback-only local runtime', () => {
  it('keeps raw production starts disabled while allowing explicit local launch', () => {
    expect(allowsLocalFixtureRuntime({NODE_ENV: 'production'})).toBe(false)
    expect(allowsLocalFixtureRuntime({})).toBe(true)
    for (const runtime of [getFixtureGitHubRuntime, getFixtureAgentTaskRuntime, getFixtureReviewRoutingRuntime]) {
      expect(runtime(local)).not.toBeNull()
      expect(runtime({...local, REVIEW_STACK_LOCAL_ONLY: undefined})).toBeNull()
    }
  })
  it.each(['preview', 'staging', 'production', 'invalid'])('cannot enable fixture authority for %s', (tier) => {
    const environment = {...local, REVIEW_STACK_DEPLOYMENT_TIER: tier}
    expect(allowsLocalFixtureRuntime(environment)).toBe(false)
    for (const runtime of [getFixtureGitHubRuntime, getFixtureAgentTaskRuntime, getFixtureReviewRoutingRuntime]) {
      expect(runtime(environment)).toBeNull()
    }
  })
  it.each(['https://public.example', 'http://0.0.0.0:3000', '', 'garbage',
    'http://user:pass@localhost:3000', 'http://localhost:3000/path', 'http://localhost:3000?x',
  ])('rejects non-loopback or malformed origin %#', (origin) => {
    expect(allowsLocalFixtureRuntime({...local, REVIEW_STACK_APP_ORIGIN: origin})).toBe(false)
  })
})
