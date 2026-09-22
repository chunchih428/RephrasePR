import {PullRequestOverview} from '@/components/github/pull-request-overview'
import {PrNotFoundView} from '@/components/github/connection-states'
import {
  pr184Overview,
  staleRoundOverviewFixture,
  lostAccessOverviewFixture,
} from '@/fixtures/github/fixtures'
import type {GitHubConnectionState, PullRequestOverviewData} from '@/fixtures/github/types'
import {createFixtureAvatar} from '@/fixtures/github/avatar'

export const dynamic = 'force-dynamic'

export default async function OverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{owner: string; repo: string; number: string}>
  searchParams?: Promise<{state?: string}>
}) {
  const {owner, repo, number} = await params
  const resolvedSearchParams = searchParams ? await searchParams : {}
  const rawState = resolvedSearchParams.state
  const validStates: GitHubConnectionState[] = [
    'connected',
    'disconnected',
    'installation-required',
    'loading',
    'empty',
    'access-denied',
    'rate-limited',
  ]
  const initialState = rawState && validStates.includes(rawState as GitHubConnectionState)
    ? (rawState as GitHubConnectionState)
    : 'connected'

  if (initialState === 'access-denied' || rawState === 'lost-access') {
    return (
      <PullRequestOverview
        owner={owner}
        repo={repo}
        number={number}
        initialState="access-denied"
        data={lostAccessOverviewFixture}
      />
    )
  }

  if (rawState === 'not-found') {
    return (
      <div style={{padding: '32px 0'}}>
        <PrNotFoundView owner={owner} repo={repo} number={number} />
      </div>
    )
  }

  let prData: PullRequestOverviewData | undefined
  if (number === '184') {
    prData = pr184Overview
  } else if (number === '179') {
    prData = staleRoundOverviewFixture
  } else if (number === '185') {
    prData = {
      repository: {
        owner,
        name: repo,
        visibility: 'private',
        defaultBranch: 'main',
      },
      pullRequest: {
        number: 185,
        title: 'Add idempotency keys to webhook consumer',
        author: 'jerry-dev',
        authorAvatarUrl: createFixtureAvatar('JD'),
        state: 'open',
        isDraft: false,
        baseBranch: 'main',
        headBranch: 'fix/webhook-idempotency',
        baseSha: 'ad982e1',
        headSha: 'e82f109',
        roundCount: 1,
        activeRoundId: 'round-e82f109',
        activeStackId: 'stack-webhook-r1',
        activeStackTitle: 'Idempotency verification · revision 1',
        activeStackStatus: 'verified',
        freshness: 'current',
        seniorApproved: 1,
        seniorTotal: 1,
        agentChecked: 1,
        agentTotal: 1,
        openDirectionsCount: 0,
        updatedAt: '2026-09-21T06:15:00.000Z',
        createdAt: '2026-09-21T05:30:00.000Z',
      },
      currentHeadSha: 'e82f109',
      baseSha: 'ad982e1',
      rounds: [
        {
          id: 'round-e82f109',
          roundNumber: 1,
          headSha: 'e82f109',
          baseSha: 'ad982e1',
          label: 'Current',
          state: 'current',
          committedAt: '2026-09-21T06:15:00.000Z',
          author: 'jerry-dev',
          commitMessage: 'Enforce delivery-ID deduplication before round creation',
          changedUnits: 2,
          addedUnits: 2,
          removedUnits: 0,
          unchangedUnits: 0,
          activeStackId: 'stack-webhook-r1',
          activeStackTitle: 'Idempotency verification · revision 1',
          activeStackGenerator: 'Local Codex · gpt-5.6',
          seniorApproved: 1,
          seniorTotal: 1,
          agentChecked: 1,
          agentTotal: 1,
          openDirectionsCount: 0,
        },
      ],
      attentionItems: [],
      accessState: 'granted',
    }
  }

  if (!prData) {
    return (
      <div style={{padding: '32px 0'}}>
        <PrNotFoundView owner={owner} repo={repo} number={number} />
      </div>
    )
  }

  return (
    <PullRequestOverview
      owner={owner}
      repo={repo}
      number={number}
      initialState={initialState}
      data={prData}
    />
  )
}
