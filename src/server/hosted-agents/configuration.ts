export interface HostedAgentConfiguration {
  readonly provider: 'gemini'
  readonly model: string
  readonly apiKey: string
  readonly maxDiffBytes: number
}

export function getHostedAgentConfiguration(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): HostedAgentConfiguration | null {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  if (tier !== 'local' || environment.REVIEW_STACK_HOSTED_AGENT_MODE !== 'gemini') return null
  const apiKey = environment.GEMINI_API_KEY?.trim()
  if (!apiKey) return null
  const configuredLimit = Number(environment.REVIEW_STACK_HOSTED_MAX_DIFF_BYTES ?? 1_048_576)
  const maxDiffBytes = Number.isSafeInteger(configuredLimit) && configuredLimit >= 16_384
    ? Math.min(configuredLimit, 4 * 1024 * 1024)
    : 1_048_576
  return {
    provider: 'gemini',
    model: environment.REVIEW_STACK_GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
    apiKey,
    maxDiffBytes,
  }
}

export function hostedAgentAvailability(
  environment: Readonly<Record<string, string | undefined>> = process.env,
) {
  const configured = getHostedAgentConfiguration(environment)
  return configured
    ? {available: true as const, provider: configured.provider, model: configured.model}
    : {
        available: false as const,
        provider: 'gemini' as const,
        message: 'Configure server-only GEMINI_API_KEY and enable local Gemini hosted-agent mode.',
      }
}
