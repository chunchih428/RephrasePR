import {NextResponse} from 'next/server'

import {createValidationAttempt} from '@/server/reviewstack/attempt-store'
import {REVIEWSTACK_LIMITS} from '@/server/reviewstack/contract'
import {spawnValidationWorker} from '@/server/reviewstack/spawn-worker'

export const runtime = 'nodejs'

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({error: {code, message}}, {status})
}

async function readLimitedBody(request: Request) {
  const declaredLength = Number.parseInt(request.headers.get('content-length') ?? '0', 10)
  if (declaredLength > REVIEWSTACK_LIMITS.compressedBytes) return null
  if (!request.body) return Buffer.alloc(0)

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let byteLength = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    byteLength += value.byteLength
    if (byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return errorResponse(403, 'ORIGIN_INVALID', 'Upload requests must come from this application.')
  }

  const contentType = request.headers.get('content-type')?.split(';', 1)[0]
  if (contentType !== 'application/vnd.reviewstack+zip' && contentType !== 'application/octet-stream') {
    return errorResponse(415, 'CONTENT_TYPE_INVALID', 'Upload one .reviewstack archive.')
  }

  let originalName = ''
  try {
    originalName = decodeURIComponent(request.headers.get('x-reviewstack-filename') ?? '')
  } catch {
    return errorResponse(400, 'BUNDLE_EXTENSION_INVALID', 'The uploaded filename is invalid.')
  }
  if (!/^[^/\\]{1,160}\.reviewstack$/i.test(originalName)) {
    return errorResponse(400, 'BUNDLE_EXTENSION_INVALID', 'The file must use the .reviewstack extension.')
  }

  const body = await readLimitedBody(request)
  if (!body) {
    return errorResponse(413, 'BUNDLE_TOO_LARGE', 'The bundle exceeds the 10 MiB upload limit.')
  }
  if (body.byteLength === 0) {
    return errorResponse(400, 'ARCHIVE_INVALID', 'The uploaded bundle is empty.')
  }

  const {attempt, created} = await createValidationAttempt(body, originalName)
  if (created || attempt.state === 'quarantined') spawnValidationWorker(attempt.id)
  return NextResponse.json(
    {attemptId: attempt.id, state: attempt.state, statusUrl: `/api/fixture/review-stacks/${attempt.id}`},
    {status: created ? 202 : 200, headers: {'Cache-Control': 'no-store'}},
  )
}
