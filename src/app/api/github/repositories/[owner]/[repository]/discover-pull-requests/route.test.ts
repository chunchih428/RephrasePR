import {afterEach, describe, expect, it, vi} from 'vitest'

import {GET} from './route'

const context = {
  params: Promise.resolve({owner: 'onnxruntime', repository: 'onnxruntime-qnn'}),
}

describe('public pull request discovery route', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns validated open PR metadata without credentials or Stack state', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{
      id: 123456,
      number: 399,
      title: 'Add tier-based test architecture',
      state: 'open',
      draft: false,
      updated_at: '2026-09-25T02:00:00.000Z',
      user: {login: 'contributor', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4'},
      base: {ref: 'main', sha: 'a'.repeat(40)},
      head: {ref: 'feature/tests', sha: 'b'.repeat(40)},
    }]), {status: 200}))
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(
      new Request('http://localhost/api/github/repositories/onnxruntime/onnxruntime-qnn/discover-pull-requests'),
      context,
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(body.pullRequests).toEqual([
      expect.objectContaining({number: 399, authorLogin: 'contributor', state: 'open'}),
    ])
    expect(JSON.stringify(body)).not.toContain('activeStack')
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/pulls?state=open'),
      expect.objectContaining({cache: 'no-store'}),
    )
  })

  it('returns a safe rate-limit response without exposing upstream content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('secret upstream body', {status: 429})))

    const response = await GET(
      new Request('http://localhost/api/github/repositories/onnxruntime/onnxruntime-qnn/discover-pull-requests'),
      context,
    )
    const body = await response.json()

    expect(response.status).toBe(429)
    expect(body.error.code).toBe('GITHUB_RATE_LIMITED')
    expect(JSON.stringify(body)).not.toContain('secret upstream body')
  })

  it('rejects invalid repository paths before contacting GitHub', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(new Request('http://localhost/api'), {
      params: Promise.resolve({owner: '..', repository: 'repo'}),
    })

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
