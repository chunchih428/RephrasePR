import {currentReleaseStage, getRuntimeReadiness} from '@/config/runtime-readiness'

export const dynamic = 'force-dynamic'

export function GET() {
  const readiness = getRuntimeReadiness()
  return Response.json(
    {
      status: readiness.ready ? 'ok' : 'not_ready',
      service: 'review-stack',
      releaseStage: currentReleaseStage,
      code: readiness.code,
    },
    {
      status: readiness.ready ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  )
}
