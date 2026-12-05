import type {NextRequest} from 'next/server'
import {NextResponse} from 'next/server'

import {currentReleaseStage, getRuntimeReadiness} from '@/config/runtime-readiness'
import {buildContentSecurityPolicy, staticSecurityHeaders} from '@/security/http-headers'

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const contentSecurityPolicy = buildContentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === 'development' ? 'development' : 'production',
  )
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('Content-Security-Policy', contentSecurityPolicy)
  requestHeaders.set('x-nonce', nonce)

  const readiness = getRuntimeReadiness()
  const response = readiness.ready
    ? NextResponse.next({request: {headers: requestHeaders}})
    : NextResponse.json(
        {status: 'not_ready', code: readiness.code, releaseStage: currentReleaseStage},
        {status: 503},
      )
  response.headers.set('Content-Security-Policy', contentSecurityPolicy)
  for (const {key, value} of staticSecurityHeaders) {
    response.headers.set(key, value)
  }
  if (!readiness.ready) response.headers.set('Cache-Control', 'no-store')
  return response
}

export const config = {
  // APIs, Server Actions, images, and prefetches must not bypass release readiness.
  // Only build-time public static assets are exempt. Per-operation authorization
  // remains mandatory when production adapters are implemented.
  matcher: ['/((?!_next/static/|favicon\\.ico$).*)'],
}
