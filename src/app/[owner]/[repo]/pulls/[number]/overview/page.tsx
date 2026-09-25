import {PullRequestOverview} from '@/components/github/pull-request-overview'
import {PrNotFoundView} from '@/components/github/connection-states'
import {lostAccessOverviewFixture} from '@/fixtures/github'
import type {GitHubConnectionState} from '@/fixtures/github'
import {loadPullRequestOverviewData} from '@/server/github/overview-data'

export const dynamic = 'force-dynamic'

export default async function OverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{owner: string; repo: string; number: string}>
  searchParams?: Promise<{state?: string; head?: string}>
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

  const prData = await loadPullRequestOverviewData(owner, repo, number)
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
      selectedHeadSha={prData.rounds.some((round) => round.headSha === resolvedSearchParams.head)
        ? resolvedSearchParams.head
        : undefined}
    />
  )
}
