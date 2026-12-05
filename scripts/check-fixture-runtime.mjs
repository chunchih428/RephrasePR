import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

// Synthetic fixture smoke only. Refuse remote origins to avoid uploading to a live service.
const origin = process.env.REVIEW_STACK_SMOKE_ORIGIN ?? 'http://localhost:3000'
const parsed = new URL(origin)
assert(parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  && !parsed.username && !parsed.password && parsed.pathname === '/' && !parsed.search && !parsed.hash,
'Fixture smoke checks require a loopback HTTP origin.')
async function request(path, options = {}) {
  const target = new URL(path, origin)
  assert.equal(target.origin, parsed.origin, 'Fixture smoke requests must stay on the configured loopback origin.')
  return fetch(target, {redirect: 'manual', signal: AbortSignal.timeout(30_000), ...options})
}
for (let attempt = 0; ; attempt++) {
  try {
    assert.equal((await request('/api/health')).status, 200)
    break
  } catch (error) {
    if (attempt >= 29) throw error
    await delay(1_000)
  }
}
const dashboard = await request('/')
assert.equal(dashboard.status, 200)
assert.match(dashboard.headers.get('content-security-policy'), /frame-ancestors 'none'/)
const html = await dashboard.text()
const staticAsset = html.match(/(?:src|href)="([^" ]*\/_next\/static\/[^" ]+)"/)?.[1]
assert(staticAsset, 'The dashboard must contain a built static asset.')
assert.equal((await request(staticAsset)).status, 200, 'Standalone static assets must be packaged.')
const fixture = await request('/api/fixture/review-stacks/example')
assert.equal(fixture.status, 200)
const bundle = new Uint8Array(await fixture.arrayBuffer())
const headers = {'Content-Type': 'application/vnd.reviewstack+zip', 'X-Reviewstack-Filename': 'synthetic-fixture.reviewstack'}
for (const untrustedHeaders of [headers, {...headers, Origin: 'https://attacker.invalid'},
  {...headers, Origin: 'https://attacker.invalid', 'X-Forwarded-Host': 'attacker.invalid', 'X-Forwarded-Proto': 'https'}]) {
  assert.equal((await request('/api/fixture/review-stacks', {method: 'POST', headers: untrustedHeaders, body: bundle})).status, 403)
}
const accepted = await request('/api/fixture/review-stacks', {method: 'POST', headers: {...headers, Origin: origin}, body: bundle})
assert([200, 202].includes(accepted.status), 'Same-origin fixture upload must be accepted.')
const attempt = await accepted.json()
assert.match(attempt.attemptId, /^[a-f0-9]{32}$/)
for (let poll = 0; ; poll++) {
  const response = await request(`/api/fixture/review-stacks/${attempt.attemptId}`)
  assert.equal(response.status, 200)
  const state = await response.json()
  assert.notEqual(state.state, 'invalid', 'The fixture worker must pass archive, patch, and final-tree checks.')
  if (state.state === 'verified') {
    const workspace = await request(state.reviewUrl)
    assert.equal(workspace.status, 200, 'Verified workspace must render.')
    assert.match(await workspace.text(), /Rephrased Commits/, 'A streamed not-found page must not pass as a workspace.')
    break
  }
  assert(poll < 44, 'The fixture worker did not finish within its bounded deadline.')
  await delay(1_000)
}
console.log('Fixture runtime passed: built assets, origin checks, worker validation, and verified workspace.')
