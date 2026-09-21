export const githubBoundaryErrorCodes = [
  'AUTHENTICATION_REQUIRED',
  'REPOSITORY_ACCESS_DENIED',
  'PULL_REQUEST_NOT_FOUND',
  'GITHUB_RATE_LIMITED',
  'GITHUB_UNAVAILABLE',
  'INVALID_REQUEST',
  'REQUEST_BODY_TOO_LARGE',
  'SNAPSHOT_CONFLICT',
  'WEBHOOK_BODY_TOO_LARGE',
  'WEBHOOK_DELIVERY_INVALID',
  'WEBHOOK_DELIVERY_CONFLICT',
  'WEBHOOK_EVENT_INVALID',
  'WEBHOOK_SIGNATURE_INVALID',
  'WEBHOOK_NOT_FOUND',
  'FIXTURE_MODE_DISABLED',
] as const

export type GitHubBoundaryErrorCode = (typeof githubBoundaryErrorCodes)[number]

const statuses: Record<GitHubBoundaryErrorCode, number> = {
  AUTHENTICATION_REQUIRED: 401,
  REPOSITORY_ACCESS_DENIED: 403,
  PULL_REQUEST_NOT_FOUND: 404,
  GITHUB_RATE_LIMITED: 429,
  GITHUB_UNAVAILABLE: 503,
  INVALID_REQUEST: 400,
  REQUEST_BODY_TOO_LARGE: 413,
  SNAPSHOT_CONFLICT: 409,
  WEBHOOK_BODY_TOO_LARGE: 413,
  WEBHOOK_DELIVERY_INVALID: 400,
  WEBHOOK_DELIVERY_CONFLICT: 409,
  WEBHOOK_EVENT_INVALID: 400,
  WEBHOOK_SIGNATURE_INVALID: 401,
  WEBHOOK_NOT_FOUND: 404,
  FIXTURE_MODE_DISABLED: 503,
}

export class GitHubBoundaryError extends Error {
  readonly status: number
  readonly retryAt?: string

  constructor(code: GitHubBoundaryErrorCode, message: string, options?: {retryAt?: string}) {
    super(message)
    this.name = 'GitHubBoundaryError'
    this.code = code
    this.status = statuses[code]
    this.retryAt = options?.retryAt
  }

  readonly code: GitHubBoundaryErrorCode
}

export function toSafeProblem(error: unknown) {
  if (error instanceof GitHubBoundaryError) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.retryAt ? {retryAt: error.retryAt} : {}),
        },
      },
    }
  }

  return {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'The request could not be completed.',
      },
    },
  }
}
