export interface HostedAgentConfiguration {
  readonly provider: 'gemini'
  readonly model: string
  readonly fallbackModels?: readonly string[]
  readonly apiKey: string
  readonly maxDiffBytes: number
}

const supportedFallbackModel = /^gemini-3(?:\.\d+)?-(?:flash|flash-lite)$/

function fallbackModels(environment: Readonly<Record<string, string | undefined>>, primary: string) {
  const configured = environment.REVIEW_STACK_GEMINI_FALLBACK_MODELS
  const candidates = configured === undefined
    ? ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
    : configured.split(',')
  return [...new Set(candidates
    .map((model) => model.trim())
    .filter((model) => model !== primary && supportedFallbackModel.test(model)))]
    .slice(0, 3)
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
  const model = environment.REVIEW_STACK_GEMINI_MODEL?.trim() || 'gemini-3.8-flash'
  return {
    provider: 'gemini',
    model,
    fallbackModels: fallbackModels(environment, model),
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
