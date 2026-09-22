import {randomUUID} from 'node:crypto'
import {chmod, lstat, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises'
import path from 'node:path'

import type {CredentialStore} from './contracts'
import {CliError} from './errors'

const MINIMUM_TOKEN_LENGTH = 20
const MAXIMUM_TOKEN_LENGTH = 4096

export function normalizeToken(input: string) {
  const token = input.replace(/[\r\n]+$/, '')
  if (
    token.length < MINIMUM_TOKEN_LENGTH ||
    token.length > MAXIMUM_TOKEN_LENGTH ||
    /[\s\u0000-\u001f\u007f]/u.test(token)
  ) {
    throw new CliError(
      'TOKEN_INPUT_INVALID',
      'The token read from stdin is empty, malformed, or outside the permitted length.',
    )
  }
  return token
}
export async function loginWithTokenStdin(input: string, credentialStore?: CredentialStore) {
  if (!credentialStore) {
    throw new CliError(
      'CREDENTIAL_STORE_NOT_CONFIGURED',
      'No credential store is configured. Configure an OS credential store or an explicit local file.',
    )
  }
  const token = normalizeToken(input)
  await credentialStore.save(token)
  return {authenticated: true as const}
}

/**
 * An opt-in local credential store for development hosts that cannot use an OS keychain.
 * There is deliberately no default path: callers must choose an absolute file explicitly.
 */
export class ExplicitFileCredentialStore implements CredentialStore {
  readonly filePath: string

  constructor(filePath: string) {
    if (!path.isAbsolute(filePath)) {
      throw new CliError(
        'CREDENTIAL_STORE_NOT_CONFIGURED',
        'The explicit credential file path must be absolute.',
      )
    }
    this.filePath = path.resolve(filePath)
  }

  async load() {
    try {
      const metadata = await lstat(this.filePath)
      if (!metadata.isFile() || metadata.isSymbolicLink()) {
        throw new CliError('AUTHENTICATION_REQUIRED', 'The configured credential is unavailable.')
      }
      return normalizeToken(await readFile(this.filePath, 'utf8'))
    } catch (error) {
      if (error instanceof CliError) throw error
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw new CliError('AUTHENTICATION_REQUIRED', 'The configured credential is unavailable.')
    }
  }

  async save(tokenInput: string) {
    const token = normalizeToken(tokenInput)
    const directory = path.dirname(this.filePath)
    const temporaryPath = `${this.filePath}.tmp-${process.pid}-${randomUUID()}`
    try {
      await mkdir(directory, {recursive: true, mode: 0o700})
      await writeFile(temporaryPath, `${token}\n`, {flag: 'wx', mode: 0o600})
      await chmod(temporaryPath, 0o600)
      await rename(temporaryPath, this.filePath)
      await chmod(this.filePath, 0o600)
    } catch {
      await rm(temporaryPath, {force: true}).catch(() => undefined)
      throw new CliError('IO_ERROR', 'The credential could not be stored securely.')
    }
  }
}

export class MemoryCredentialStore implements CredentialStore {
  #token: string | null = null

  async load() {
    return this.#token
  }

  async save(token: string) {
    this.#token = normalizeToken(token)
  }
}
