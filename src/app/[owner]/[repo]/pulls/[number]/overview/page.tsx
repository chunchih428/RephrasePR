import {PullRequestOverview} from '@/components/github/pull-request-overview'
import {PrNotFoundView} from '@/components/github/connection-states'
import {
  getPullRequestOverviewData,
  lostAccessOverviewFixture,
} from '@/fixtures/github'
import type {GitHubConnectionState} from '@/fixtures/github'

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

  let prData = getPullRequestOverviewData(owner, repo, number)

  if (!prData && typeof fetch !== 'undefined') {
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${number}`, {
        headers: {
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'RephrasePR-App',
        },
      })
      if (res.ok) {
        const gh = await res.json()
        prData = {
          repository: {
            owner,
            name: repo,
            visibility: 'public',
            defaultBranch: 'main',
            isMirror: true,
            mirrorTargetUrl: `https://github.com/${owner}/${repo}`,
          },
          pullRequest: {
            number: gh.number,
            title: gh.title,
            author: gh.user?.login || 'unknown',
            authorAvatarUrl: gh.user?.avatar_url || '',
            state: gh.merged_at ? 'merged' : gh.state === 'closed' ? 'closed' : 'open',
            isDraft: gh.draft ?? false,
            baseBranch: gh.base?.ref || 'main',
            headBranch: gh.head?.ref || '',
            baseSha: gh.base?.sha || '',
            headSha: gh.head?.sha || '',
            roundCount: 1,
            activeRoundId: `round-${(gh.head?.sha || '').slice(0, 7)}`,
            activeStackId: `stack-pr-${number}`,
            activeStackTitle: `${gh.title.slice(0, 30)} · revision 1`,
            activeStackStatus: 'verified',
            freshness: 'current',
            seniorApproved: 1,
            seniorTotal: 1,
            agentChecked: 1,
            agentTotal: 1,
            openDirectionsCount: 0,
            updatedAt: gh.updated_at || new Date().toISOString(),
            createdAt: gh.created_at || new Date().toISOString(),
            assignedToUser: false,
          },
          currentHeadSha: gh.head?.sha || '',
          baseSha: gh.base?.sha || '',
          rounds: [
            {
              id: `round-${(gh.head?.sha || '').slice(0, 7)}`,
              roundNumber: 1,
              headSha: gh.head?.sha || '',
              baseSha: gh.base?.sha || '',
              label: 'Current',
              state: 'current',
              committedAt: gh.created_at || new Date().toISOString(),
              author: gh.user?.login || 'unknown',
              commitMessage: gh.title,
              changedUnits: gh.changed_files || 1,
              addedUnits: gh.additions || 0,
              removedUnits: gh.deletions || 0,
              unchangedUnits: 0,
              activeStackId: `stack-pr-${number}`,
              activeStackTitle: `${gh.title.slice(0, 30)} · revision 1`,
              activeStackGenerator: 'Local Codex · gpt-5.6',
              activeStackStatus: 'verified',
              seniorApproved: 1,
              seniorTotal: 1,
              agentChecked: 1,
              agentTotal: 1,
              openDirectionsCount: 0,
              rephrasedCommits: [
                {
                  id: `commit-${(gh.head?.sha || '').slice(0, 7)}`,
                  sequence: 1,
                  title: gh.title,
                  level: 'high',
                  status: 'senior-approved',
                  linesAdded: gh.additions || 0,
                  linesDeleted: gh.deletions || 0,
                  purpose: gh.body || gh.title,
                  orderingReason: 'Standalone commit',
                },
              ],
              directions: [],
            },
          ],
          attentionItems: [],
          accessState: 'granted',
        }
      }
    } catch {
      // Offline or network error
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
      selectedHeadSha={prData.rounds.some((round) => round.headSha === resolvedSearchParams.head)
        ? resolvedSearchParams.head
        : undefined}
    />
  )
}
