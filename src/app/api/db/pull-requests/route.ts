import {NextResponse} from 'next/server'
import {
  getPullRequestsFromDb,
  upsertPullRequestInDb,
  deletePullRequestInDb,
} from '@/server/db/pull-requests'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const {searchParams} = new URL(request.url)
    const owner = searchParams.get('owner')
    const repo = searchParams.get('repo')

    if (!owner || !repo) {
      return NextResponse.json({error: 'Missing owner or repo'}, {status: 400})
    }

    const pullRequests = await getPullRequestsFromDb(owner, repo)
    return NextResponse.json({pullRequests: pullRequests ?? []})
  } catch (error) {
    return NextResponse.json({error: String(error)}, {status: 500})
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const {owner, repo, pullRequest} = body as {
      owner: string
      repo: string
      pullRequest: GitHubPullRequestSummary
    }

    if (!owner || !repo || !pullRequest) {
      return NextResponse.json({error: 'Invalid payload'}, {status: 400})
    }

    await upsertPullRequestInDb(owner, repo, pullRequest)
    return NextResponse.json({success: true, number: pullRequest.number})
  } catch (error) {
    return NextResponse.json({error: String(error)}, {status: 500})
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json()
    const {owner, repo, prNumber} = body as {
      owner: string
      repo: string
      prNumber: number
    }

    if (!owner || !repo || !prNumber) {
      return NextResponse.json({error: 'Missing parameters'}, {status: 400})
    }

    await deletePullRequestInDb(owner, repo, prNumber)
    return NextResponse.json({success: true, prNumber})
  } catch (error) {
    return NextResponse.json({error: String(error)}, {status: 500})
  }
}
