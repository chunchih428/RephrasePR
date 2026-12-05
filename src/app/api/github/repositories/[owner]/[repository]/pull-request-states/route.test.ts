import {afterEach, describe, expect, it, vi} from 'vitest'

import {GET} from './route'

const context = {
  params: Promise.resolve({owner: 'onnxruntime', repository: 'onnxruntime-qnn'}),
}

describe('public pull request state route', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns merged, closed, and open states for exact mirror target PRs', async () => {
    const upstream = new Map<number, Record<string, unknown>>([
      [860, {number: 860, state: 'closed', merged_at: '2026-09-28T17:41:40Z', updated_at: '2026-09-28T17:41:42Z'}],
      [608, {number: 608, state: 'closed', merged_at: null, updated_at: '2026-10-05T10:21:53Z'}],
      [745, {number: 745, state: 'open', merged_at: null, updated_at: '2026-09-09T05:51:27Z'}],
    ])
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const number = Number(String(input).split('/').at(-1))
      return new Response(JSON.stringify(upstream.get(number)), {status: 200})
    })
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(new Request(
      'http://localhost/api/github/repositories/onnxruntime/onnxruntime-qnn/pull-request-states?numbers=860,608,745',
    ), context)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      pullRequests: [
        {number: 860, state: 'merged'},
        {number: 608, state: 'closed'},
        {number: 745, state: 'open'},
      ],
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/onnxruntime/onnxruntime-qnn/pulls/860',
      expect.objectContaining({cache: 'no-store'}),
    )
  })

  it('rejects invalid or unbounded PR number lists before contacting GitHub', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await GET(new Request(
      'http://localhost/api/github/repositories/onnxruntime/onnxruntime-qnn/pull-request-states?numbers=0,NaN',
    ), context)

    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('omits a missing target PR without changing the remaining states', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).endsWith('/999')) return new Response(null, {status: 404})
      return new Response(JSON.stringify({
        number: 745,
        state: 'open',
        merged_at: null,
        updated_at: '2026-09-09T05:51:27Z',
      }), {status: 200})
    }))

    const response = await GET(new Request(
      'http://localhost/api/github/repositories/onnxruntime/onnxruntime-qnn/pull-request-states?numbers=999,745',
    ), context)

    await expect(response.json()).resolves.toMatchObject({
      pullRequests: [{number: 745, state: 'open'}],
    })
  })
})
