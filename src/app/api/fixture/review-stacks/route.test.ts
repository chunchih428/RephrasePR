import {describe, expect, it} from 'vitest'

import {POST} from './route'

describe('fixture Review Stack upload route', () => {
  it('rejects cross-origin upload requests before reading content', async () => {
    const response = await POST(
      new Request('http://localhost/api/fixture/review-stacks', {
        method: 'POST',
        body: new Uint8Array([1]),
        headers: {
          Origin: 'https://attacker.invalid',
          'Content-Type': 'application/vnd.reviewstack+zip',
          'X-ReviewStack-Filename': 'fixture.reviewstack',
        },
      }),
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({error: {code: 'ORIGIN_INVALID'}})
  })

  it('rejects a non-reviewstack filename before quarantine', async () => {
    const response = await POST(
      new Request('http://localhost/api/fixture/review-stacks', {
        method: 'POST',
        body: new Uint8Array([1]),
        headers: {
          Origin: 'http://localhost',
          'Content-Type': 'application/vnd.reviewstack+zip',
          'X-ReviewStack-Filename': 'fixture.zip',
        },
      }),
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: {code: 'BUNDLE_EXTENSION_INVALID'},
    })
  })
})
