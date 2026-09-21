import {createHmac} from 'node:crypto'

import {describe, expect, it} from 'vitest'

import {verifyGitHubWebhookSignature} from './webhook-signature'

const secret = 'a-fixture-secret-long-enough'

describe('verifyGitHubWebhookSignature', () => {
  it('authenticates the exact raw bytes before exposing a verified payload', () => {
    const body = Buffer.from('{"action":"synchronize"}')
    const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`

    const verified = verifyGitHubWebhookSignature(body, signature, [secret])

    expect(verified.body).toEqual(body)
    expect(verified.payloadSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it.each([null, '', 'sha1=abc', 'sha256=xyz', `sha256=${'0'.repeat(64)}`])(
    'rejects a missing, malformed, or mismatched signature: %s',
    (signature) => {
      expect(() =>
        verifyGitHubWebhookSignature(Buffer.from('{not json'), signature, [secret]),
      ).toThrowError(expect.objectContaining({code: 'WEBHOOK_SIGNATURE_INVALID'}))
    },
  )

  it('rejects a valid signature after any body byte changes', () => {
    const body = Buffer.from('{"action":"opened"}')
    const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`

    expect(() =>
      verifyGitHubWebhookSignature(
        Buffer.from('{"action":"reopened"}'),
        signature,
        [secret],
      ),
    ).toThrowError(expect.objectContaining({code: 'WEBHOOK_SIGNATURE_INVALID'}))
  })
})

