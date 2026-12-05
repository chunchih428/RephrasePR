/** An explicit public origin avoids trusting forwarded Host headers behind a proxy. */
export function isSameOriginRequest(request: Request, options: {
  allowMissing?: boolean
  environment?: Readonly<Record<string, string | undefined>>
} = {}) {
  const configured = (options.environment ?? process.env).REVIEW_STACK_APP_ORIGIN
  let expected: string
  if (configured !== undefined) {
    try {
      const parsed = new URL(configured)
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
      if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) ||
        parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash ||
        ![parsed.origin, `${parsed.origin}/`].includes(configured)) return false
      expected = parsed.origin
    } catch {
      return false
    }
  } else {
    expected = new URL(request.url).origin
  }
  const origin = request.headers.get('origin')
  return origin === expected || (origin === null && options.allowMissing === true)
}
