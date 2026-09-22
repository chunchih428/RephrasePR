export const cliErrorCodes = [
  'CLI_USAGE_INVALID',
  'CREDENTIAL_STORE_NOT_CONFIGURED',
  'TOKEN_INPUT_INVALID',
  'AUTHENTICATION_REQUIRED',
  'ACCESS_DENIED',
  'TASK_NOT_FOUND',
  'TASK_EXPIRED',
  'PROTOCOL_UNSUPPORTED',
  'BUNDLE_INVALID',
  'IDEMPOTENCY_CONFLICT',
  'REMOTE_UNAVAILABLE',
  'IO_ERROR',
  'INTERNAL_ERROR',
] as const

export type CliErrorCode = (typeof cliErrorCodes)[number]

const exitCodes: Record<CliErrorCode, number> = {
  CLI_USAGE_INVALID: 2,
  CREDENTIAL_STORE_NOT_CONFIGURED: 3,
  TOKEN_INPUT_INVALID: 3,
  AUTHENTICATION_REQUIRED: 3,
  ACCESS_DENIED: 4,
  TASK_NOT_FOUND: 5,
  TASK_EXPIRED: 6,
  PROTOCOL_UNSUPPORTED: 7,
  BUNDLE_INVALID: 8,
  IDEMPOTENCY_CONFLICT: 9,
  REMOTE_UNAVAILABLE: 10,
  IO_ERROR: 11,
  INTERNAL_ERROR: 1,
}
export class CliError extends Error {
  readonly exitCode: number

  constructor(
    readonly code: CliErrorCode,
    message: string,
    readonly details?: Record<string, string | number | boolean>,
  ) {
    super(message)
    this.name = 'CliError'
    this.exitCode = exitCodes[code]
  }
}

const BEARER_TOKEN = /\bBearer\s+[^\s,;]+/gi

export function redactSecrets(value: string, secrets: readonly string[] = []) {
  let redacted = value.replace(BEARER_TOKEN, 'Bearer [REDACTED]')
  for (const secret of secrets) {
    if (secret.length >= 8) redacted = redacted.split(secret).join('[REDACTED]')
  }
  return redacted
}

export function asSafeCliError(error: unknown, secrets: readonly string[] = []) {
  if (error instanceof CliError) {
    return new CliError(error.code, redactSecrets(error.message, secrets), error.details)
  }
  return new CliError('INTERNAL_ERROR', 'The command could not be completed.')
}
