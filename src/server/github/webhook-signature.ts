import {createHash, createHmac, timingSafeEqual} from 'node:crypto'

import {GitHubBoundaryError} from './errors'

const verifiedBody = Symbol('verified-github-webhook-body')

export interface VerifiedWebhookBody {
  readonly [verifiedBody]: true
  readonly body: Buffer
  readonly payloadSha256: string
}

export function verifyGitHubWebhookSignature(
  body: Buffer,
  signatureHeader: string | null,
  secrets: readonly string[],
): VerifiedWebhookBody {
  const match = /^sha256=([0-9a-f]{64})$/.exec(signatureHeader ?? '')
  if (!match || secrets.length === 0 || secrets.some((secret) => secret.length < 16)) {
    throw new GitHubBoundaryError(
      'WEBHOOK_SIGNATURE_INVALID',
      'The webhook signature could not be verified.',
    )
  }

  const provided = Buffer.from(match[1], 'hex')
  let valid = false
  for (const secret of secrets) {
    const expected = createHmac('sha256', secret).update(body).digest()
    valid = timingSafeEqual(provided, expected) || valid
  }
  if (!valid) {
    throw new GitHubBoundaryError(
      'WEBHOOK_SIGNATURE_INVALID',
      'The webhook signature could not be verified.',
    )
  }

  return Object.freeze({
    [verifiedBody]: true as const,
    body: Buffer.from(body),
    payloadSha256: createHash('sha256').update(body).digest('hex'),
  })
}

