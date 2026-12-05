/** NODE_ENV selects build optimizations; deployment tier still owns release access. */
export function allowsLocalFixtureRuntime(environment: Readonly<Record<string, string | undefined>>) {
  const tier = environment.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  if (tier !== 'local') return false
  if (environment.NODE_ENV !== 'production') return true
  // Only the loopback-only local launcher sets this opt-in. Raw npm start stays disabled.
  if (environment.REVIEW_STACK_DEPLOYMENT_TIER !== 'local' || environment.REVIEW_STACK_LOCAL_ONLY !== '1') return false
  try {
    const origin = new URL(environment.REVIEW_STACK_APP_ORIGIN ?? '')
    return origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
      && !origin.username && !origin.password && origin.pathname === '/' && !origin.search && !origin.hash
  } catch {
    return false
  }
}
