export type AgentTaskErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'REPOSITORY_ACCESS_DENIED'
  | 'INVALID_REQUEST'
  | 'INVALID_IDEMPOTENCY_KEY'
  | 'TASK_NOT_FOUND'
  | 'TASK_EXPIRED'
  | 'TASK_ALREADY_SUCCEEDED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'STACK_NOT_VERIFIED'
  | 'ACTIVATION_CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'FIXTURE_MODE_DISABLED'

const statusByCode: Record<AgentTaskErrorCode, number> = {
  AUTHENTICATION_REQUIRED: 401,
  REPOSITORY_ACCESS_DENIED: 403,
  INVALID_REQUEST: 400,
  INVALID_IDEMPOTENCY_KEY: 400,
  TASK_NOT_FOUND: 404,
  TASK_EXPIRED: 410,
  TASK_ALREADY_SUCCEEDED: 409,
  IDEMPOTENCY_CONFLICT: 409,
  STACK_NOT_VERIFIED: 409,
  ACTIVATION_CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  FIXTURE_MODE_DISABLED: 503,
}

export class AgentTaskError extends Error {
  constructor(
    readonly code: AgentTaskErrorCode,
    message: string,
    readonly details?: Record<string, string | number | boolean>,
  ) {
    super(message)
    this.name = 'AgentTaskError'
  }

  get status() {
    return statusByCode[this.code]
  }
}
