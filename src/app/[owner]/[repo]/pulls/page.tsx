import {PullRequestsView} from '@/components/github/pull-requests-view'
import type {GitHubConnectionState} from '@/fixtures/github/types'
import {getPullRequestsFromDb} from '@/server/db/pull-requests'

export const dynamic = 'force-dynamic'

export default async function PullRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{owner: string; repo: string}>
  searchParams?: Promise<{state?: string}>
}) {
  const {owner, repo} = await params
  const resolvedSearchParams = searchParams ? await searchParams : {}
  const stateParam = resolvedSearchParams.state as GitHubConnectionState | undefined
  const validStates: GitHubConnectionState[] = [
    'connected',
    'disconnected',
    'installation-required',
    'loading',
    'empty',
    'access-denied',
    'rate-limited',
  ]
  const initialState = stateParam && validStates.includes(stateParam) ? stateParam : 'connected'

  const dbPullRequests = await getPullRequestsFromDb(owner, repo).catch(() => undefined)

  return (
    <PullRequestsView
      owner={owner}
      repo={repo}
      initialState={initialState}
      pullRequests={dbPullRequests ?? undefined}
    />
  )
}
