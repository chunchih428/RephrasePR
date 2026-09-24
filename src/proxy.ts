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
  return response
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        {type: 'header', key: 'next-router-prefetch'},
        {type: 'header', key: 'purpose', value: 'prefetch'},
      ],
    },
  ],
}
