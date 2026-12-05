import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const [address, status] = process.argv.slice(2)
const parsed = new URL(address)
assert(parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  && !parsed.username && !parsed.password, 'Readiness checks require a loopback HTTP origin.')
assert(['200', '503'].includes(status), 'Expected status must be 200 or 503.')
for (let attempt = 0; ; attempt++) {
  try {
    const response = await fetch(address, {redirect: 'manual', signal: AbortSignal.timeout(2_000)})
    assert.equal(response.status, Number(status))
    break
  } catch (error) {
    if (attempt >= 59) throw error
    await delay(1_000)
  }
}
