import {RepositoriesView} from '@/components/github/repositories-view'
import type {GitHubConnectionState} from '@/fixtures/github/types'

export const dynamic = 'force-dynamic'

export default async function RepositoriesPage({
  searchParams,
}: {
  searchParams?: Promise<{state?: string}>
}) {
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

  return <RepositoriesView initialState={initialState} />
}
