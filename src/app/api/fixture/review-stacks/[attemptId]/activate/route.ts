import {NextResponse} from 'next/server'

import {activateVerifiedAttempt} from '@/server/reviewstack/attempt-store'

export const runtime = 'nodejs'

export async function POST(
  request: Request,
  {params}: {params: Promise<{attemptId: string}>},
) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json(
      {error: {code: 'ORIGIN_INVALID', message: 'Activation must come from this application.'}},
      {status: 403},
    )
  }
  const {attemptId} = await params
  if (!/^[a-f0-9]{32}$/.test(attemptId)) {
    return NextResponse.json({error: {code: 'NOT_FOUND', message: 'Stack not found.'}}, {status: 404})
  }
  const result = await activateVerifiedAttempt(attemptId)
  if (!result) {
    return NextResponse.json(
      {error: {code: 'STACK_NOT_VERIFIED', message: 'Only a verified draft can be activated.'}},
      {status: 409},
    )
  }
  return NextResponse.json({state: 'active', ...result}, {headers: {'Cache-Control': 'no-store'}})
}
