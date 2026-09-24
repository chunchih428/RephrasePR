import {describe, expect, it} from 'vitest'

import {buildContentSecurityPolicy, staticSecurityHeaders} from './http-headers'

describe('HTTP security baseline', () => {
  it('uses a request nonce and blocks active embedding', () => {
    const policy = buildContentSecurityPolicy('fixture-nonce_123=')

    expect(policy).toContain("script-src 'self' 'nonce-fixture-nonce_123=' 'strict-dynamic'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("img-src 'self' data:")
    expect(policy).not.toContain('avatars.githubusercontent.com')
    expect(policy).not.toContain("script-src 'self' 'unsafe-inline'")
    expect(policy).not.toContain("'unsafe-eval'")
  })

  it('allows framework evaluation only in development mode', () => {
    const policy = buildContentSecurityPolicy('fixture-nonce_123=', 'development')

    expect(policy).toContain(
      "script-src 'self' 'nonce-fixture-nonce_123=' 'strict-dynamic' 'unsafe-eval'",
    )
  })

  it('rejects a nonce that could corrupt the CSP header', () => {
    expect(() => buildContentSecurityPolicy("bad'; script-src *")).toThrow(
      'unsupported characters',
    )
  })

  it('sets the minimum response hardening headers', () => {
    const headers = new Map(staticSecurityHeaders.map(({key, value}) => [key, value]))

    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('X-Frame-Options')).toBe('DENY')
    expect(headers.get('Strict-Transport-Security')).toContain('max-age=')
    expect(headers.get('Permissions-Policy')).toContain('camera=()')
  })
})
