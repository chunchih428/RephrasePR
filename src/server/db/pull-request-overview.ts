import type {GitHubPullRequestSummary, PullRequestOverviewData, ReviewRoundHistoryItem} from '@/fixtures/github/types'
import {registerDynamicReviewRound} from '@/server/github/fixture/dynamic-round-registry'
import {durableReviewStackPersistenceEnabled} from '@/server/reviewstack/database-persistence'
import {getPullRequestsFromDb} from './pull-requests'
import {prisma} from './prisma'
import {readVerifiedAgentReviewEvidence} from '@/server/reviewstack/attempt-store'

/** Resolve persisted versions after the caller has established current public access. */
export async function getPersistedPullRequestOverview(
  owner: string,
  repository: string,
  number: number,
  live?: {roundId: string; pullRequest: Pick<GitHubPullRequestSummary,
    'headSha' | 'baseSha' | 'title' | 'state' | 'isDraft' | 'baseBranch' | 'headBranch' | 'updatedAt'>},
): Promise<PullRequestOverviewData | null> {
  if (!durableReviewStackPersistenceEnabled()) return null
  const metadata = await prisma.repository.findUnique({where: {owner_name: {owner, name: repository}},
    select: {visibility: true, defaultBranch: true}})
  // This fallback has no authenticated private-repository source access.
  if (!metadata || metadata.visibility !== 'PUBLIC') return null
  const summaries = await getPullRequestsFromDb(owner, repository)
  const storedPullRequest = summaries?.find((entry) => entry.number === number)
  if (!storedPullRequest) return null
  const pullRequest = {...storedPullRequest, ...live?.pullRequest}
  const records = await prisma.reviewRound.findMany({
    where: {pullRequest: {githubNumber: number, repository: {owner, name: repository}}},
    orderBy: {createdAt: 'desc'},
    include: {
      activeStack: {select: {stackRevisionId: true}},
      stackRevisions: {
        where: {state: 'VERIFIED'},
        orderBy: {revisionNumber: 'desc'},
        include: {
          commits: {
            orderBy: {sequence: 'asc'},
            select: {
              stableKey: true, sequence: true, title: true, level: true, risk: true,
              humanReviewStates: {where: {status: 'APPROVED'}, select: {status: true}, take: 1},
              agentCheckState: {include: {currentAgentCheck: {select: {verdict: true}}}},
            },
          },
        },
      },
    },
  })
  const rounds: ReviewRoundHistoryItem[] = await Promise.all(records.map(async (record, index) => {
    registerDynamicReviewRound({
      repository: {owner, name: repository}, pullRequestNumber: number,
      reviewRoundId: record.id, baseSha: record.baseSha, originalHeadSha: record.originalHeadSha,
    })
    const revision = record.stackRevisions.find((entry) => entry.id === record.activeStack?.stackRevisionId)
      ?? record.stackRevisions[0]
    const commits = revision?.commits ?? []
    const evidence = revision && /^[a-f0-9]{32}$/.test(revision.id)
      ? await readVerifiedAgentReviewEvidence(revision.id) : null
    const agentPassed = (id: string) => evidence?.commits.some((entry) => entry.id === id && entry.verdict === 'passed')
    const isCurrent = record.baseSha === pullRequest.baseSha && record.originalHeadSha === pullRequest.headSha
    return {
      id: record.id, roundNumber: records.length - index,
      headSha: record.originalHeadSha.slice(0, 7), baseSha: record.baseSha.slice(0, 7),
      label: isCurrent ? 'Current' : 'Historical', state: isCurrent ? 'current' : 'historical',
      committedAt: record.createdAt.toISOString(), author: pullRequest.author,
      commitMessage: pullRequest.title, changedUnits: commits.length,
      addedUnits: 0, removedUnits: 0, unchangedUnits: 0,
      activeStackId: revision?.id, activeStackTitle: revision?.title,
      activeStackGenerator: revision?.generator,
      activeStackStatus: revision ? record.activeStack?.stackRevisionId === revision.id ? 'verified' : 'draft' : 'none',
      seniorApproved: commits.filter((commit) => commit.humanReviewStates.length > 0).length,
      seniorTotal: commits.length,
      agentChecked: commits.filter((commit) => agentPassed(commit.stableKey) || commit.agentCheckState?.currentAgentCheck?.verdict === 'PASSED').length,
      agentTotal: commits.filter((commit) => commit.level === 'LOW' || evidence?.commits.some((entry) => entry.id === commit.stableKey)).length,
      openDirectionsCount: 0,
      rephrasedCommits: commits.map((commit) => ({
        id: commit.stableKey, sequence: commit.sequence, title: commit.title,
        level: commit.level === 'LOW' ? 'low' : 'high',
        status: commit.humanReviewStates.length > 0 ? 'senior-approved'
          : agentPassed(commit.stableKey) || commit.agentCheckState?.currentAgentCheck?.verdict === 'PASSED' ? 'agent-checked' : 'pending',
      })),
      directions: [],
    }
  }))
  if (rounds.length === 0) return null
  if (live && !rounds.some((round) => round.state === 'current')) {
    rounds.unshift({id: live.roundId, roundNumber: rounds.length + 1,
      headSha: pullRequest.headSha.slice(0, 7), baseSha: pullRequest.baseSha.slice(0, 7),
      label: 'Current', state: 'current', committedAt: pullRequest.updatedAt,
      author: pullRequest.author, commitMessage: pullRequest.title, changedUnits: 0,
      addedUnits: 0, removedUnits: 0, unchangedUnits: 0, activeStackStatus: 'none',
      seniorApproved: 0, seniorTotal: 0, agentChecked: 0, agentTotal: 0,
      openDirectionsCount: 0, rephrasedCommits: [], directions: []})
  }
  const currentRound = rounds.find((round) => round.state === 'current')
  return {
    repository: {owner, name: repository, visibility: 'public', defaultBranch: metadata.defaultBranch,
      isMirror: true, mirrorTargetUrl: `https://github.com/${owner}/${repository}`},
    pullRequest: {...pullRequest, roundCount: rounds.length, activeRoundId: currentRound?.id,
      activeStackId: currentRound?.activeStackId, activeStackTitle: currentRound?.activeStackTitle,
      activeStackStatus: currentRound?.activeStackStatus ?? 'none',
      seniorApproved: currentRound?.seniorApproved ?? 0, seniorTotal: currentRound?.seniorTotal ?? 0,
      agentChecked: currentRound?.agentChecked ?? 0, agentTotal: currentRound?.agentTotal ?? 0},
    currentHeadSha: pullRequest.headSha, baseSha: pullRequest.baseSha,
    rounds, attentionItems: [], accessState: 'granted',
  }
}
