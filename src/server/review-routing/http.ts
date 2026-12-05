import {isSameOriginRequest} from '@/security/request-origin'
import {GitHubBoundaryError, toSafeProblem} from '@/server/github/errors'
import {ReviewRoutingError} from './errors'

const headers = {
  'Cache-Control': 'no-store, max-age=0',
  'Content-Type': 'application/json; charset=utf-8',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  Vary: 'Authorization',
  'X-Content-Type-Options': 'nosniff',
}

export function reviewJson(body: unknown, status = 200, extraHeaders?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: {...headers, ...Object.fromEntries(new Headers(extraHeaders))},
  })
}

export function reviewProblem(error: unknown) {
  if (error instanceof ReviewRoutingError) {
    return reviewJson({error: {code: error.code, message: error.message}}, error.status, {
      'Content-Type': 'application/problem+json; charset=utf-8',
    })
  }
  if (error instanceof GitHubBoundaryError) {
    const problem = toSafeProblem(error)
    return reviewJson(problem.body, problem.status, {
      'Content-Type': 'application/problem+json; charset=utf-8',
    })
  }
  return reviewJson(
    {error: {code: 'INTERNAL_ERROR', message: 'The request could not be completed.'}},
    500,
    {'Content-Type': 'application/problem+json; charset=utf-8'},
  )
}

export function requireReviewRuntime<T>(runtime: T | null): T {
  if (!runtime) {
    throw new ReviewRoutingError(
      'FIXTURE_MODE_DISABLED',
      'The review routing fixture boundary is disabled in this deployment.',
    )
  }
  return runtime
}

export function requireSameOrigin(request: Request) {
  if (!isSameOriginRequest(request, {allowMissing: true})) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The request origin is not allowed.')
  }
}

export function requireJson(request: Request) {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
    throw new ReviewRoutingError('INVALID_REQUEST', 'Content-Type must be application/json.')
  }
}
