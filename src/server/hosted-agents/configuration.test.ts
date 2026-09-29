import {describe, expect, it} from 'vitest'

import {getHostedAgentConfiguration, hostedAgentAvailability} from './configuration'

describe('hosted-agent configuration', () => {
  it('fails closed without a server-only Gemini key', () => {
    const environment = {
      REVIEW_STACK_DEPLOYMENT_TIER: 'local',
      REVIEW_STACK_HOSTED_AGENT_MODE: 'gemini',
    }
    expect(getHostedAgentConfiguration(environment)).toBeNull()
    expect(hostedAgentAvailability(environment)).toMatchObject({available: false})
  })

  it('is disabled outside the local deployment tier even when a key exists', () => {
    expect(getHostedAgentConfiguration({
      REVIEW_STACK_DEPLOYMENT_TIER: 'production',
      REVIEW_STACK_HOSTED_AGENT_MODE: 'gemini',
      GEMINI_API_KEY: 'secret',
    })).toBeNull()
  })

  it('uses the stable configured model without exposing the key through availability', () => {
    const environment = {
      REVIEW_STACK_DEPLOYMENT_TIER: 'local',
      REVIEW_STACK_HOSTED_AGENT_MODE: 'gemini',
      GEMINI_API_KEY: 'secret',
      REVIEW_STACK_GEMINI_MODEL: 'gemini-3.8-flash',
    }
    expect(getHostedAgentConfiguration(environment)).toMatchObject({
      apiKey: 'secret',
      fallbackModels: ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    })
    expect(hostedAgentAvailability(environment)).toEqual({
      available: true,
      provider: 'gemini',
      model: 'gemini-3.8-flash',
    })
    expect(JSON.stringify(hostedAgentAvailability(environment))).not.toContain('secret')
  })

  it('accepts only bounded Gemini 3.x text fallbacks', () => {
    expect(getHostedAgentConfiguration({
      REVIEW_STACK_DEPLOYMENT_TIER: 'local',
      REVIEW_STACK_HOSTED_AGENT_MODE: 'gemini',
      GEMINI_API_KEY: 'secret',
      REVIEW_STACK_GEMINI_MODEL: 'gemini-3.5-flash-lite',
      REVIEW_STACK_GEMINI_FALLBACK_MODELS: [
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'arbitrary-model',
        'gemini-3.5-flash',
      ].join(','),
    })).toMatchObject({fallbackModels: ['gemini-3.5-flash']})
  })
})
