import {afterEach, describe, expect, it, vi} from 'vitest'
import {NextRequest} from 'next/server'
import {unstable_doesMiddlewareMatch} from 'next/experimental/testing/server'

import {config, proxy} from '@/proxy'

afterEach(() => vi.unstubAllEnvs())

const protectedPaths = [
  '/',
  '/onnxruntime/onnxruntime-qnn/pulls/745/overview',
  '/api/db/pull-requests',
  '/api/github/import-pr',
  '/api/agent-tasks/task-1/results',
  '/api/rounds/round-1/active-stack',
  '/api/webhooks/github',
  '/api/health',
  '/_next/image?url=%2Fprivate.png&w=64&q=75',
]

describe('release boundary', () => {
  it.each(protectedPaths)('covers %s including prefetch requests', (url) => {
    for (const headers of [{}, {'next-router-prefetch': '1', purpose: 'prefetch'}]) {
      expect(unstable_doesMiddlewareMatch({config, nextConfig: {}, url, headers})).toBe(true)
    }
  })

  it.each(['staging', 'production', 'invalid'])('fails closed for %s on reads and writes', async (tier) => {
    vi.stubEnv('REVIEW_STACK_DEPLOYMENT_TIER', tier)
    for (const method of ['GET', 'POST', 'DELETE', 'OPTIONS']) {
      const response = proxy(new NextRequest('https://example.test/api/db/pull-requests', {
        method,
        headers: {'next-router-prefetch': '1', purpose: 'prefetch'},
      }))
      expect(response.status).toBe(503)
      expect(response.headers.get('x-middleware-next')).toBeNull()
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(await response.json()).toMatchObject({status: 'not_ready'})
    }
  })

  it.each(['local', 'preview'])('preserves the %s workflow', (tier) => {
    vi.stubEnv('REVIEW_STACK_DEPLOYMENT_TIER', tier)
    const response = proxy(new NextRequest('https://example.test/api/health'))
    expect(response.headers.get('x-middleware-next')).toBe('1')
  })

  it.each(['/_next/static/chunks/app.js', '/favicon.ico'])('allows public build assets at %s', (url) => {
    expect(unstable_doesMiddlewareMatch({config, nextConfig: {}, url})).toBe(false)
  })
})
