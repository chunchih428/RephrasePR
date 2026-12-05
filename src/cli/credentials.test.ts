import {mkdtemp, mkdir, readFile, rm, stat, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterEach, describe, expect, it} from 'vitest'

import {ExplicitFileCredentialStore, loginWithTokenStdin, MemoryCredentialStore, normalizeToken} from './credentials'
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

describe('explicit private credential file', () => {
  const roots: string[] = []
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
  })
  async function root() {
    const directory = await mkdtemp(path.join(tmpdir(), 'review-stack-credential-test-'))
    roots.push(directory)
    return directory
  }

  it('requires an explicit absolute path and treats missing credentials as signed out', async () => {
    expect(() => new ExplicitFileCredentialStore('relative-token')).toThrowError(expect.objectContaining({code: 'CREDENTIAL_STORE_NOT_CONFIGURED'}))
    expect(await new ExplicitFileCredentialStore(path.join(await root(), 'missing')).load()).toBeNull()
  })

  it('atomically replaces credentials in a private directory', async () => {
    const file = path.join(await root(), 'private', 'token')
    const store = new ExplicitFileCredentialStore(file)
    await store.save('fixture-first-credential-value')
    await store.save('fixture-replaced-credential-value')
    expect(await store.load()).toBe('fixture-replaced-credential-value')
    expect(await readFile(file, 'utf8')).toBe('fixture-replaced-credential-value\n')
    if (process.platform !== 'win32') expect((await stat(file)).mode & 0o777).toBe(0o600)
  })

  it('rejects directories, malformed stored tokens, and unwritable targets without echoing credentials', async () => {
    const directory = await root()
    const file = path.join(directory, 'token')
    await mkdir(file)
    await expect(new ExplicitFileCredentialStore(file).load()).rejects.toMatchObject({code: 'AUTHENTICATION_REQUIRED'})
    const malformed = path.join(directory, 'malformed')
    await writeFile(malformed, 'short')
    await expect(new ExplicitFileCredentialStore(malformed).load()).rejects.toMatchObject({code: 'TOKEN_INPUT_INVALID'})
    const parentFile = path.join(directory, 'not-a-directory')
    await writeFile(parentFile, '')
    await expect(new ExplicitFileCredentialStore(path.join(parentFile, 'token')).save('fixture-private-credential-value'))
      .rejects.toMatchObject({code: 'IO_ERROR', message: 'The credential could not be stored securely.'})
  })
})
