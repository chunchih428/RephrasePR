import {createHash} from 'node:crypto'

import type {CredentialStore, HttpTransport} from './contracts'
import {normalizeToken} from './credentials'
import {CliError, type CliErrorCode, redactSecrets} from './errors'

const MAXIMUM_RESPONSE_BYTES = 1024 * 1024
const TASK_ID = /^[A-Za-z0-9_.:-]{1,128}$/
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{16,128}$/

function normalizeApiBase(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new CliError('CLI_USAGE_INVALID', 'The API base URL is invalid.')
  }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1'
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new CliError(
      'CLI_USAGE_INVALID',
      'The API base must use HTTPS (HTTP is allowed only for loopback) and contain no credentials.',
    )
  }
  return url
}

function errorCodeForStatus(status: number): CliErrorCode {
  if (status === 401) return 'AUTHENTICATION_REQUIRED'
  if (status === 403) return 'ACCESS_DENIED'
  if (status === 404) return 'TASK_NOT_FOUND'
  if (status === 409) return 'IDEMPOTENCY_CONFLICT'
  if (status === 410) return 'TASK_EXPIRED'
  return 'REMOTE_UNAVAILABLE'
}

function errorCodeForRemote(value: unknown, status: number): CliErrorCode {
  const code =
    typeof value === 'object' && value !== null && 'code' in value
      ? (value as {code?: unknown}).code
      : typeof value === 'object' && value !== null && 'error' in value &&
          typeof (value as {error?: unknown}).error === 'object' &&
          (value as {error: object}).error !== null &&
          'code' in (value as {error: object}).error
        ? ((value as {error: {code?: unknown}}).error.code)
        : undefined
  if (code === 'AUTHENTICATION_REQUIRED' || code === 'TASK_TOKEN_INVALID') {
    return 'AUTHENTICATION_REQUIRED'
  }
  if (code === 'REPOSITORY_ACCESS_DENIED') return 'ACCESS_DENIED'
  if (code === 'TASK_NOT_FOUND' || code === 'NOT_FOUND') return 'TASK_NOT_FOUND'
  if (code === 'TASK_EXPIRED') return 'TASK_EXPIRED'
  if (code === 'PROTOCOL_UNSUPPORTED') return 'PROTOCOL_UNSUPPORTED'
  if (code === 'IDEMPOTENCY_CONFLICT' || code === 'TASK_ALREADY_SUCCEEDED') {
    return 'IDEMPOTENCY_CONFLICT'
  }
  if (
    typeof code === 'string' &&
    [
      'UNSAFE_BUNDLE',
      'SCHEMA_INVALID',
      'SHA_BINDING_MISMATCH',
      'PATCH_CHECKSUM_MISMATCH',
      'PATCH_APPLICATION_FAILED',
      'FINAL_TREE_MISMATCH',
      'HUNK_COVERAGE_INVALID',
      'DEPENDENCY_CYCLE',
      'PAYLOAD_TOO_LARGE',
    ].includes(code)
  ) {
    return 'BUNDLE_INVALID'
  }
  return errorCodeForStatus(status)
}

async function readJsonResponse(response: Response, token: string) {
  const body = await response.text()
  if (Buffer.byteLength(body) > MAXIMUM_RESPONSE_BYTES) {
    throw new CliError('REMOTE_UNAVAILABLE', 'The server response exceeded the permitted size.')
  }
  if (response.ok && !body) return {}
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new CliError('REMOTE_UNAVAILABLE', 'The server returned an invalid response.')
  }
  if (response.ok) return value

  const remoteError =
    typeof value === 'object' && value !== null && 'error' in value
      ? (value as {error?: unknown}).error
      : undefined
  const remoteMessage =
    typeof remoteError === 'object' && remoteError !== null && 'message' in remoteError
      ? (remoteError as {message?: unknown}).message
      : typeof value === 'object' && value !== null && 'title' in value
        ? (value as {title?: unknown}).title
        : undefined
  throw new CliError(
    errorCodeForRemote(value, response.status),
    typeof remoteMessage === 'string'
      ? redactSecrets(remoteMessage.slice(0, 500), [token])
      : `The server rejected the request (${response.status}).`,
  )
}

function assertTaskId(taskId: string) {
  if (!TASK_ID.test(taskId)) throw new CliError('CLI_USAGE_INVALID', 'The task ID is invalid.')
}

export function resultIdempotencyKey(taskId: string, bundle: Buffer) {
  assertTaskId(taskId)
  const digest = createHash('sha256').update(bundle).digest('hex')
  return `result:${digest}`
}

export class AgentTaskHttpClient {
  readonly #apiBase: URL
  readonly #credentials: CredentialStore
  readonly #fetch: HttpTransport

  constructor(
    apiBase: string,
    credentials: CredentialStore,
    transport: HttpTransport = fetch,
  ) {
    this.#apiBase = normalizeApiBase(apiBase)
    this.#credentials = credentials
    this.#fetch = transport
  }

  async #token() {
    const stored = await this.#credentials.load()
    if (!stored) throw new CliError('AUTHENTICATION_REQUIRED', 'Run auth login before this command.')
    try {
      return normalizeToken(stored)
    } catch {
      throw new CliError('AUTHENTICATION_REQUIRED', 'The stored credential is invalid.')
    }
  }

  #url(pathname: string) {
    const base = this.#apiBase.toString().endsWith('/')
      ? this.#apiBase.toString()
      : `${this.#apiBase.toString()}/`
    return new URL(pathname.replace(/^\//, ''), base).toString()
  }

  async #request(pathname: string, init: RequestInit) {
    const token = await this.#token()
    let response: Response
    try {
      response = await this.#fetch(this.#url(pathname), {
        ...init,
        cache: 'no-store',
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          ...init.headers,
        },
      })
    } catch (error) {
      if (error instanceof CliError) throw error
      throw new CliError('REMOTE_UNAVAILABLE', 'The Review Stack service is unavailable.')
    }
    return readJsonResponse(response, token)
  }

  async pullTask(taskId: string) {
    assertTaskId(taskId)
    return this.#request(`/api/agent-tasks/${encodeURIComponent(taskId)}/bundle`, {method: 'GET'})
  }

  async taskStatus(taskId: string) {
    assertTaskId(taskId)
    return this.#request(`/api/agent-tasks/${encodeURIComponent(taskId)}`, {method: 'GET'})
  }

  async pushResult(input: {bundle: Buffer; taskId: string; idempotencyKey?: string}) {
    assertTaskId(input.taskId)
    const idempotencyKey = input.idempotencyKey ?? resultIdempotencyKey(input.taskId, input.bundle)
    if (!IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new CliError('CLI_USAGE_INVALID', 'The idempotency key is invalid.')
    }
    const digest = createHash('sha256').update(input.bundle).digest('hex')
    const response = await this.#request(
      `/api/agent-tasks/${encodeURIComponent(input.taskId)}/results`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          'Idempotency-Key': idempotencyKey,
          'X-ReviewStack-Filename': 'result.reviewstack',
          'X-Review-Stack-SHA256': digest,
        },
        body: new Uint8Array(input.bundle),
      },
    )
    return {response, idempotencyKey, bundleSha256: digest}
  }
}
