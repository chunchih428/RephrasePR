import {describe, expect, it} from 'vitest'

import {loginWithTokenStdin, MemoryCredentialStore, normalizeToken} from './credentials'
import {CliError, redactSecrets} from './errors'

describe('CLI credential handling', () => {
  it('removes only line endings and never accepts whitespace-bearing tokens', async () => {
    const store = new MemoryCredentialStore()
    await expect(loginWithTokenStdin('token-value-that-is-long-enough\r\n', store)).resolves.toEqual({
      authenticated: true,
    })
    await expect(store.load()).resolves.toBe('token-value-that-is-long-enough')
    expect(() => normalizeToken('token value that is long enough')).toThrowError(
      expect.objectContaining<Partial<CliError>>({code: 'TOKEN_INPUT_INVALID'}),
    )
  })

  it('fails closed when no credential store was explicitly configured', async () => {
    await expect(loginWithTokenStdin('token-value-that-is-long-enough')).rejects.toMatchObject({
      code: 'CREDENTIAL_STORE_NOT_CONFIGURED',
      exitCode: 3,
    })
  })

  it('redacts bearer values and known credentials', () => {
    const token = 'token-value-that-is-long-enough'
    expect(redactSecrets(`Bearer ${token}; echoed=${token}`, [token])).toBe(
      'Bearer [REDACTED]; echoed=[REDACTED]',
    )
  })
})
