import {describe, expect, it} from 'vitest'
import {GET} from './route'

describe('verify-pr API route', () => {
  it('returns 400 when parameters are missing or invalid', async () => {
    const res1 = await GET(new Request('http://localhost/api/github/verify-pr'))
    expect(res1.status).toBe(400)
    const data1 = await res1.json()
    expect(data1.verified).toBe(false)

    const res2 = await GET(new Request('http://localhost/api/github/verify-pr?owner=onnxruntime&repo=onnxruntime-qnn&pullNumber=abc'))
    expect(res2.status).toBe(400)

    const res3 = await GET(new Request('http://localhost/api/github/verify-pr?owner=onnxruntime&repo=onnxruntime-qnn&pullNumber=-5'))
    expect(res3.status).toBe(400)
  })

  it('rejects malicious characters in owner or repo', async () => {
    const res = await GET(new Request('http://localhost/api/github/verify-pr?owner=onnx<script>&repo=test&pullNumber=1'))
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.verified).toBe(false)
  })

  it('verifies PR #700 from onnxruntime-qnn fixtures', async () => {
    const res = await GET(new Request('http://localhost/api/github/verify-pr?owner=onnxruntime&repo=onnxruntime-qnn&pullNumber=700'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.verified).toBe(true)
    expect(data.exists).toBe(true)
    expect(data.pullRequest.number).toBe(700)
    expect(data.pullRequest.title).toBe('Return ORT_DEVICE_RESET on SSR failures in QNN EP')
    expect(data.pullRequest.author).toBe('kuanyul-qti')
  })

  it('verifies PR #850 from onnxruntime-qnn fixtures', async () => {
    const res = await GET(new Request('http://localhost/api/github/verify-pr?owner=onnxruntime&repo=onnxruntime-qnn&pullNumber=850'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.verified).toBe(true)
    expect(data.exists).toBe(true)
    expect(data.pullRequest.number).toBe(850)
    expect(data.pullRequest.title).toBe('[CI] Fix CI failure.')
  })
})
