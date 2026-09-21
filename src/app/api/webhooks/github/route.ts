import {FIXTURE_WEBHOOK_SECRET} from '@/server/github/fixture/fixture-data'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {
  GITHUB_WEBHOOK_MAX_BYTES,
  jsonResponse,
  problemResponse,
  readLimitedBody,
  requireFixtureRuntime,
  requireJsonContentType,
} from '@/server/github/http'
import {verifyGitHubWebhookSignature} from '@/server/github/webhook-signature'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const services = requireFixtureRuntime(getFixtureGitHubRuntime())
    requireJsonContentType(request)
    const body = await readLimitedBody(
      request,
      GITHUB_WEBHOOK_MAX_BYTES,
      'WEBHOOK_BODY_TOO_LARGE',
    )
    const verified = verifyGitHubWebhookSignature(
      body,
      request.headers.get('x-hub-signature-256'),
      [FIXTURE_WEBHOOK_SECRET],
    )
    const result = await services.webhookIngestion.ingest(verified, {
      deliveryId: request.headers.get('x-github-delivery'),
      eventName: request.headers.get('x-github-event'),
    })
    return jsonResponse(
      {
        deliveryId: result.delivery.deliveryId,
        accepted: true,
        duplicate: !result.created,
      },
      {status: 202},
    )
  } catch (error) {
    return problemResponse(error)
  }
}
