import {NextResponse} from 'next/server'

import {readValidationAttempt} from '@/server/reviewstack/attempt-store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  {params}: {params: Promise<{attemptId: string}>},
) {
  const {attemptId} = await params
  if (!/^[a-f0-9]{32}$/.test(attemptId)) {
    return NextResponse.json({error: {code: 'NOT_FOUND', message: 'Attempt not found.'}}, {status: 404})
  }
  const attempt = await readValidationAttempt(attemptId)
  if (!attempt) {
    return NextResponse.json({error: {code: 'NOT_FOUND', message: 'Attempt not found.'}}, {status: 404})
  }
  const reviewUrl =
    attempt.state === 'verified' && attempt.target
      ? `/${attempt.target.repository}/pulls/${attempt.target.pullRequestNumber}/rounds/${attempt.target.originalHeadSha.slice(0, 7)}/stack/${attempt.id}`
      : undefined
  return NextResponse.json(
    {...attempt, ...(reviewUrl ? {reviewUrl} : {})},
    {headers: {'Cache-Control': 'no-store'}},
  )
}
