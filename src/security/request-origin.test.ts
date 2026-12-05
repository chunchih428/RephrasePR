import {describe, expect, it} from 'vitest'
import {isSameOriginRequest} from './request-origin'

const request = (origin?: string) => new Request('http://internal:3000/api/upload', {
  headers: {...(origin ? {origin} : {}), host: 'attacker.invalid',
    'x-forwarded-host': 'attacker.invalid', 'x-forwarded-proto': 'https'},
})

describe('configured application origin', () => {
  it('accepts only the exact configured browser origin regardless of internal or forwarded host', () => {
    const environment = {REVIEW_STACK_APP_ORIGIN: 'https://review.example'}
    expect(isSameOriginRequest(request('https://review.example'), {environment})).toBe(true)
    for (const origin of ['https://attacker.invalid', 'http://review.example', 'https://review.example:444', 'null']) {
      expect(isSameOriginRequest(request(origin), {environment})).toBe(false)
    }
  })
  it.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000', 'https://review.example/'])(
    'supports an explicit trusted origin %s', (origin) => {
      expect(isSameOriginRequest(request(new URL(origin).origin), {environment: {REVIEW_STACK_APP_ORIGIN: origin}})).toBe(true)
    },
  )
  it.each(['', 'garbage', 'http://public.example', 'https://user:pass@review.example',
    'https://review.example/path', 'https://review.example?query', 'https://review.example/#fragment', 'file:///tmp',
  ])('fails closed for invalid configured origin %#', (origin) => {
    expect(isSameOriginRequest(request(), {allowMissing: true, environment: {REVIEW_STACK_APP_ORIGIN: origin}})).toBe(false)
  })
  it('preserves the request URL fallback and explicit bearer-API handling of missing Origin', () => {
    expect(isSameOriginRequest(request('http://internal:3000'), {environment: {}})).toBe(true)
    expect(isSameOriginRequest(request(), {environment: {}})).toBe(false)
    expect(isSameOriginRequest(request(), {environment: {}, allowMissing: true})).toBe(true)
    expect(isSameOriginRequest(request('https://attacker.invalid'), {environment: {}, allowMissing: true})).toBe(false)
  })
})
