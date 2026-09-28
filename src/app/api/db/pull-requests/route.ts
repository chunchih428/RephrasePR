import {NextResponse} from 'next/server'
import {
  getPullRequestsFromDb,
  upsertPullRequestInDb,
  deletePullRequestInDb,
} from '@/server/db/pull-requests'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'
import {
  agentJson,
  agentProblem,
  requireJson,
  requireSameOrigin,
} from '@/server/agent-tasks/http'
import {AgentTaskError} from '@/server/agent-tasks/errors'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import type {AgentTaskRecord} from '@/server/agent-tasks/types'
import {
  clearValidationAttemptsForPullRequest,
  restoreClearedValidationAttempts,
} from '@/server/reviewstack/attempt-store'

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
    if (pullRequests === null) {
      return NextResponse.json(
        {error: 'Repository mirror not found.'},
        {status: 404},
      )
    }
    return NextResponse.json({pullRequests})
  } catch {
    return NextResponse.json(
      {error: 'The pull request mirror is temporarily unavailable.'},
      {status: 503},
    )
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
  let clearedAttempts: Awaited<ReturnType<typeof clearValidationAttemptsForPullRequest>> = []
  let revokedTasks: Array<{taskId: string; state: AgentTaskRecord['state']}> = []
  const agentRuntime = getFixtureAgentTaskRuntime()
  try {
    const startedAt = performance.now()
    requireSameOrigin(request)
    requireJson(request)
    const body = await request.json() as Record<string, unknown>
    const {owner, repo, prNumber} = body as {
      owner: string
      repo: string
      prNumber: number
    }

    if (
      Object.keys(body).sort().join(',') !== 'owner,prNumber,repo' ||
      typeof owner !== 'string' || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner) ||
      typeof repo !== 'string' || !/^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/.test(repo) ||
      typeof prNumber !== 'number' || !Number.isSafeInteger(prNumber) || prNumber < 1
    ) {
      throw new AgentTaskError('INVALID_REQUEST', 'The pull request clear request is invalid.')
    }

    revokedTasks = agentRuntime?.store.revokePullRequestTasks({
      repository: {owner, name: repo},
      pullRequestNumber: prNumber,
    }) ?? []
    const attemptClearStartedAt = performance.now()
    clearedAttempts = await clearValidationAttemptsForPullRequest({
      repository: `${owner}/${repo}`,
      pullRequestNumber: prNumber,
    })
    const attemptClearFinishedAt = performance.now()
    const result = await deletePullRequestInDb(owner, repo, prNumber)
    const databaseFinishedAt = performance.now()
    agentRuntime?.store.clearReviewRounds(result.clearedReviewRoundIds)
    return agentJson({
      success: true,
      prNumber,
      deletedMirror: result.deleted,
      clearedStackRevisions: result.clearedStackRevisions,
      clearedValidationAttempts: clearedAttempts.length,
    }, 200, {
      'Server-Timing': [
        `attempt-store;dur=${(attemptClearFinishedAt - attemptClearStartedAt).toFixed(1)}`,
        `database;dur=${(databaseFinishedAt - attemptClearFinishedAt).toFixed(1)}`,
        `total;dur=${(databaseFinishedAt - startedAt).toFixed(1)}`,
      ].join(', '),
    })
  } catch (error) {
    if (clearedAttempts.length > 0) {
      try {
        await restoreClearedValidationAttempts(clearedAttempts)
      } catch {
        // The original safe error remains authoritative; a retry re-runs the idempotent clear.
      }
    }
    if (revokedTasks.length > 0) agentRuntime?.store.restoreRevokedTasks(revokedTasks)
    return agentProblem(error)
  }
}
