export interface SecurityHeader {
  key: string
  value: string
}

export type ContentSecurityPolicyMode = 'development' | 'production'

export interface ContentSecurityPolicyOptions {
  allowEval?: boolean
  mode?: ContentSecurityPolicyMode
}

export function buildContentSecurityPolicy(
  nonce: string,
  modeOrOptions?: ContentSecurityPolicyMode | ContentSecurityPolicyOptions,
) {
  if (!/^[A-Za-z0-9+/=_-]+$/.test(nonce)) {
    throw new Error('CSP nonce contains unsupported characters.')
  }

  const allowEval =
    typeof modeOrOptions === 'string'
      ? modeOrOptions === 'development'
      : (modeOrOptions?.allowEval ?? (modeOrOptions?.mode === 'development' || process.env.NODE_ENV === 'development'))

  const scriptDirectives = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(allowEval ? ["'unsafe-eval'"] : []),
  ]

  return [
    "default-src 'self'",
    `script-src ${scriptDirectives.join(' ')}`,
    // Primer and Next currently emit framework-owned inline styles. Script execution remains nonce-bound.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "media-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ')
}

export const staticSecurityHeaders: readonly SecurityHeader[] = [
  {key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups'},
  {key: 'Cross-Origin-Resource-Policy', value: 'same-origin'},
  {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  {key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains'},
  {key: 'X-Content-Type-Options', value: 'nosniff'},
  {key: 'X-DNS-Prefetch-Control', value: 'off'},
  {key: 'X-Frame-Options', value: 'DENY'},
]
