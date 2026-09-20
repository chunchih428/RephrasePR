export const currentReleaseStage = 'slice-0' as const

export type DeploymentTier = 'local' | 'preview' | 'staging' | 'production'

export interface RuntimeReadiness {
  tier: DeploymentTier
  ready: boolean
  code: 'READY' | 'RELEASE_GATE_INCOMPLETE' | 'INVALID_DEPLOYMENT_TIER'
}

const allowedTiers = new Set<DeploymentTier>(['local', 'preview', 'staging', 'production'])

export function getRuntimeReadiness(
  environment: Record<string, string | undefined> = process.env,
): RuntimeReadiness {
  const requestedTier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  if (!allowedTiers.has(requestedTier as DeploymentTier)) {
    return {tier: 'local', ready: false, code: 'INVALID_DEPLOYMENT_TIER'}
  }

  const tier = requestedTier as DeploymentTier
  if (tier === 'staging' || tier === 'production') {
    return {tier, ready: false, code: 'RELEASE_GATE_INCOMPLETE'}
  }

  return {tier, ready: true, code: 'READY'}
}
