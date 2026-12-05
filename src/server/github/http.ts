import {isSameOriginRequest} from '@/security/request-origin'
import {GitHubBoundaryError, toSafeProblem} from './errors'

export const GITHUB_API_MAX_JSON_BYTES = 8 * 1024
export const GITHUB_WEBHOOK_MAX_BYTES = 1024 * 1024

const responseHeaders = {
  'Cache-Control': 'no-store, max-age=0',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Type': 'application/json; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  Vary: 'Authorization',
  'X-Content-Type-Options': 'nosniff',
}

export function jsonResponse(body: unknown, init?: {status?: number}) {
  return Response.json(body, {status: init?.status ?? 200, headers: responseHeaders})
}

export function problemResponse(error: unknown) {
  const problem = toSafeProblem(error)
  return jsonResponse(problem.body, {status: problem.status})
}

export function requireFixtureRuntime<T>(runtime: T | null): T {
  if (!runtime) {
    throw new GitHubBoundaryError(
      'FIXTURE_MODE_DISABLED',
      'The GitHub fixture boundary is disabled in this deployment.',
    )
  }
  return runtime
}

export function requireJsonContentType(request: Request) {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'Content-Type must be application/json.')
  }
}

export function requireSafeOrigin(request: Request) {
  if (!isSameOriginRequest(request, {allowMissing: true})) {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'The request origin is not allowed.')
  }
}

export async function readLimitedBody(
  request: Request,
  maxBytes: number,
  tooLargeCode: 'REQUEST_BODY_TOO_LARGE' | 'WEBHOOK_BODY_TOO_LARGE' = 'REQUEST_BODY_TOO_LARGE',
) {
  const contentLength = request.headers.get('content-length')
  if (contentLength) {
    const declared = Number(contentLength)
    if (!Number.isSafeInteger(declared) || declared < 0) {
      throw new GitHubBoundaryError('INVALID_REQUEST', 'Content-Length is invalid.')
    }
    if (declared > maxBytes) {
      throw new GitHubBoundaryError(tooLargeCode, 'The request body is too large.')
    }
  }
  if (!request.body) return Buffer.alloc(0)

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new GitHubBoundaryError(tooLargeCode, 'The request body is too large.')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

export async function readJsonObject(request: Request, maxBytes = GITHUB_API_MAX_JSON_BYTES) {
  const body = await readLimitedBody(request, maxBytes)
  let value: unknown
  try {
    value = JSON.parse(body.toString('utf8'))
  } catch {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'The request body is not valid JSON.')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'The request body must be a JSON object.')
  }
  return value as Record<string, unknown>
}
