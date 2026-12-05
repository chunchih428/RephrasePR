// A blocked release must not expose pages, APIs, images, or prefetch responses.
// Run only against an isolated packaging candidate, never an already-approved site.
const origin = process.env.REVIEW_STACK_SMOKE_ORIGIN ?? 'http://127.0.0.1:3001'
const parsed = new URL(origin)
if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)
  || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
  throw new Error('Release boundary checks require a loopback HTTP origin.')
}

for (const pathname of ['/', '/api/health', '/api/db/pull-requests', '/api/github/import-pr',
  '/api/agent-tasks/packaging-only/results', '/_next/image?url=%2Ffixture.png&w=64&q=75']) {
  for (const prefetch of [false, true]) {
    for (const method of ['GET', 'POST', 'DELETE', 'OPTIONS']) {
      const response = await fetch(new URL(pathname, origin), {
        redirect: 'manual',
        method,
        signal: AbortSignal.timeout(10_000),
        headers: prefetch ? {'next-router-prefetch': '1', purpose: 'prefetch'} : {},
      })
      if (response.status !== 503 || response.headers.get('cache-control') !== 'no-store') {
        throw new Error('A packaging candidate bypassed the production release boundary.')
      }
      const body = await response.json()
      if (body.code !== 'RELEASE_GATE_INCOMPLETE') {
        throw new Error('The release boundary returned an unexpected diagnostic.')
      }
    }
  }
}
console.log('Release boundary passed: pages/APIs/images/prefetches remain blocked.')
