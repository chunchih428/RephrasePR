import type {HostedGenerationDiagnostic} from './types'

export class HostedGenerationError extends Error {
  constructor(readonly diagnostic: HostedGenerationDiagnostic) {
    super(diagnostic.message)
    this.name = 'HostedGenerationError'
  }
}

export function safeHostedGenerationDiagnostic(error: unknown): HostedGenerationDiagnostic {
  if (error instanceof HostedGenerationError) return error.diagnostic
  return {
    code: 'BUNDLE_BUILD_FAILED',
    message: 'The hosted generation worker could not complete the Review Stack.',
  }
}
