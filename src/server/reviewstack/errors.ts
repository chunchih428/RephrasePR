export type BundleErrorCode =
  | 'BUNDLE_EXTENSION_INVALID'
  | 'BUNDLE_TOO_LARGE'
  | 'ARCHIVE_INVALID'
  | 'ARCHIVE_LIMIT_EXCEEDED'
  | 'ARCHIVE_UNSAFE_MEMBER'
  | 'ARCHIVE_UNEXPECTED_MEMBER'
  | 'SCHEMA_INVALID'
  | 'PROTOCOL_UNSUPPORTED'
  | 'SHA_BINDING_MISMATCH'
  | 'CHECKSUM_MISMATCH'
  | 'PATCH_SEQUENCE_INVALID'
  | 'PATCH_APPLICATION_FAILED'
  | 'PATCH_OUTPUT_UNSAFE'
  | 'FINAL_TREE_MISMATCH'
  | 'VALIDATION_INTERNAL_ERROR'

export interface SafeDiagnostic {
  code: BundleErrorCode
  message: string
  details?: Record<string, string | number | boolean>
}

export class BundleValidationError extends Error {
  readonly diagnostic: SafeDiagnostic

  constructor(code: BundleErrorCode, message: string, details?: SafeDiagnostic['details']) {
    super(message)
    this.name = 'BundleValidationError'
    this.diagnostic = {code, message, ...(details ? {details} : {})}
  }
}

export function toSafeDiagnostic(error: unknown): SafeDiagnostic {
  if (error instanceof BundleValidationError) return error.diagnostic
  return {
    code: 'VALIDATION_INTERNAL_ERROR',
    message: 'Validation stopped because of an internal error. Retry with the same bundle.',
  }
}
