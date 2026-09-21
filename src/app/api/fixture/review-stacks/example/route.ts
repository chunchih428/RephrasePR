import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {NextResponse} from 'next/server'

export const runtime = 'nodejs'

export async function GET() {
  const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
  return new NextResponse(body, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="fixture-valid.reviewstack"',
      'Content-Type': 'application/vnd.reviewstack+zip',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
