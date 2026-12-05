import type {PullRequestOverviewData} from '@/fixtures/github'
import type {ReviewRoundHistoryItem} from '@/fixtures/github/types'
import {getPullRequestOverviewData} from '@/fixtures/github'
import {getFixtureGitHubRuntime} from './fixture/fixture-runtime'
import {registerDynamicReviewRound} from './fixture/dynamic-round-registry'
import type {GitHubPullRequestSnapshot, GitHubRepositoryRef} from './types'
import {getPersistedPullRequestOverview} from '@/server/db/pull-request-overview'
import {findLatestVerifiedAttemptForTarget, readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {getReviewProgress} from '@/domain/review-stack'
import {fixtureReviewStackRound} from './fixture/fixture-data'

async function withVerifiedFixtureRound(fixture: PullRequestOverviewData): Promise<PullRequestOverviewData> {
  const target = fixtureReviewStackRound
  if (fixture.repository.owner !== target.repository.owner || fixture.repository.name !== target.repository.name ||
    fixture.pullRequest.number !== target.pullRequestNumber) return fixture
  const attempt = await findLatestVerifiedAttemptForTarget({
    repository: `${target.repository.owner}/${target.repository.name}`, pullRequestNumber: target.pullRequestNumber,
    baseSha: target.baseSha, originalHeadSha: target.originalHeadSha,
  })
  const workspace = attempt ? await readVerifiedWorkspace(attempt.id) : null
  if (!attempt || !workspace) return fixture
  const stack = workspace.activeStack
  const progress = getReviewProgress(stack.commits)
  const round: ReviewRoundHistoryItem = {
    ...fixture.rounds[0], id: workspace.activeRoundId, roundNumber: fixture.rounds.length + 1,
    headSha: target.originalHeadSha.slice(0, 7), baseSha: target.baseSha.slice(0, 7), label: 'Current', state: 'current',
    committedAt: attempt.createdAt, author: workspace.pullRequest.author, commitMessage: workspace.pullRequest.title,
    activeStackId: stack.id, activeStackTitle: stack.title, activeStackGenerator: stack.generator,
    activeStackStatus: attempt.activatedAt ? 'verified' : 'draft', changedUnits: stack.commits.length,
    addedUnits: 0, removedUnits: 0, unchangedUnits: 0, openDirectionsCount: 0,
    seniorApproved: progress.humanApproved, seniorTotal: progress.humanTotal,
    agentChecked: progress.agentChecked, agentTotal: progress.agentTotal,
    rephrasedCommits: stack.commits.map((commit) => ({id: commit.id, sequence: commit.sequence, title: commit.title,
      level: commit.level === 'low' ? 'low' : 'high',
      status: commit.status === 'senior-approved' ? 'senior-approved'
        : commit.agentReview?.verdict === 'passed' || commit.status === 'agent-checked' ? 'agent-checked' : 'pending'})),
    directions: [],
  }
  registerDynamicReviewRound({repository: {owner: target.repository.owner, name: target.repository.name},
    pullRequestNumber: target.pullRequestNumber, reviewRoundId: round.id,
    baseSha: target.baseSha, originalHeadSha: target.originalHeadSha})
  return {
    ...fixture, currentHeadSha: target.originalHeadSha, baseSha: target.baseSha,
    pullRequest: {...fixture.pullRequest, headSha: target.originalHeadSha, baseSha: target.baseSha,
      activeRoundId: round.id, activeStackId: stack.id, activeStackTitle: stack.title,
      activeStackStatus: attempt.activatedAt ? 'verified' : 'draft', roundCount: fixture.rounds.length + 1,
      seniorApproved: progress.humanApproved, seniorTotal: progress.humanTotal},
    rounds: [round, ...fixture.rounds.map((prior) => ({...prior, state: 'historical' as const, label: 'Historical'}))],
  }
}

interface PublicGitHubPullRequest {
  id?: number
  number?: number
  title?: string
  state?: string
  draft?: boolean
  merged_at?: string | null
  created_at?: string
  updated_at?: string
  user?: {login?: string; avatar_url?: string}
  base?: {
    ref?: string
    sha?: string
    repo?: {id?: number; private?: boolean; default_branch?: string}
  }
  head?: {ref?: string; sha?: string}
}

const ownerPattern = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/
const repositoryPattern = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/
const shaPattern = /^[a-f0-9]{40}$/

function validPublicSnapshot(value: PublicGitHubPullRequest, pullRequestNumber: number) {
  return (
    value.number === pullRequestNumber &&
    Number.isSafeInteger(value.id) &&
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    typeof value.user?.login === 'string' &&
    typeof value.base?.ref === 'string' &&
    typeof value.head?.ref === 'string' &&
    typeof value.base?.sha === 'string' &&
    shaPattern.test(value.base.sha) &&
    typeof value.head?.sha === 'string' &&
    shaPattern.test(value.head.sha) &&
    typeof value.updated_at === 'string' &&
    Number.isFinite(Date.parse(value.updated_at))
  )
}

/** Public read fallback. It registers the exact Round but never invents a Stack. */
export async function loadPullRequestOverviewData(
  owner: string,
  repository: string,
  number: string,
): Promise<PullRequestOverviewData | null> {
  const fixture = getPullRequestOverviewData(owner, repository, Number(number))
  if (fixture) return withVerifiedFixtureRound(fixture)

  const pullRequestNumber = Number(number)
  if (
    !ownerPattern.test(owner) ||
    !repositoryPattern.test(repository) ||
    !Number.isSafeInteger(pullRequestNumber) ||
    pullRequestNumber < 1
  ) return null

  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls/${pullRequestNumber}`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'RephrasePR-App',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: AbortSignal.timeout(8_000),
      },
    )
    if (!response.ok) return null
    const github = await response.json() as PublicGitHubPullRequest
    if (!validPublicSnapshot(github, pullRequestNumber)) return null
    if (github.base?.repo?.private !== false) return null

    const baseSha = github.base!.sha!
    const headSha = github.head!.sha!
    const author = github.user!.login!
    const repositoryRef: GitHubRepositoryRef = {
      githubRepositoryId: String(github.base?.repo?.id ?? `${owner}/${repository}`),
      installationId: 'local-public-read',
      owner,
      name: repository,
      visibility: github.base?.repo?.private ? 'private' : 'public',
    }
    const snapshot: GitHubPullRequestSnapshot = {
      githubPullRequestId: String(github.id),
      number: pullRequestNumber,
      title: github.title!,
      authorLogin: author,
      state: github.merged_at ? 'merged' : github.state === 'closed' ? 'closed' : 'open',
      draft: github.draft === true,
      base: {ref: github.base!.ref!, sha: baseSha},
      head: {ref: github.head!.ref!, sha: headSha},
      updatedAt: github.updated_at!,
    }
    const fixtureRuntime = getFixtureGitHubRuntime()
    const synchronized = fixtureRuntime
      ? await fixtureRuntime.reviewRounds.synchronizePullRequest(repositoryRef, snapshot)
      : null
    const roundId = synchronized?.reviewRound.id ?? `round-${headSha.slice(0, 12)}`
    registerDynamicReviewRound({
      repository: {owner, name: repository},
      pullRequestNumber,
      reviewRoundId: roundId,
      baseSha,
      originalHeadSha: headSha,
    })
    const shortHead = headSha.slice(0, 7)

    // Re-check public access before exposing persisted source-derived stack metadata.
    const persisted = await getPersistedPullRequestOverview(owner, repository, pullRequestNumber, {
      roundId, pullRequest: {headSha, baseSha, title: snapshot.title, state: snapshot.state,
        isDraft: snapshot.draft, baseBranch: snapshot.base.ref, headBranch: snapshot.head.ref,
        updatedAt: snapshot.updatedAt},
    }).catch(() => null)
    if (persisted) return persisted

    const data: PullRequestOverviewData = {
      repository: {
        owner,
        name: repository,
        visibility: repositoryRef.visibility,
        defaultBranch: github.base?.repo?.default_branch ?? github.base!.ref!,
        isMirror: true,
        mirrorTargetUrl: `https://github.com/${owner}/${repository}`,
      },
      pullRequest: {
        number: pullRequestNumber,
        title: github.title!,
        author,
        authorAvatarUrl: github.user?.avatar_url ?? '',
        state: snapshot.state,
        isDraft: snapshot.draft,
        baseBranch: snapshot.base.ref,
        headBranch: snapshot.head.ref,
        baseSha,
        headSha,
        roundCount: 1,
        activeRoundId: roundId,
        activeStackStatus: 'none',
        freshness: 'current',
        seniorApproved: 0,
        seniorTotal: 0,
        agentChecked: 0,
        agentTotal: 0,
        openDirectionsCount: 0,
        updatedAt: snapshot.updatedAt,
        createdAt: github.created_at ?? snapshot.updatedAt,
        assignedToUser: false,
      },
      currentHeadSha: headSha,
      baseSha,
      rounds: [{
        id: roundId,
        roundNumber: 1,
        headSha: shortHead,
        baseSha: baseSha.slice(0, 7),
        label: 'Current',
        state: 'current',
        committedAt: github.created_at ?? snapshot.updatedAt,
        author,
        commitMessage: github.title!,
        changedUnits: 0,
        addedUnits: 0,
        removedUnits: 0,
        unchangedUnits: 0,
        activeStackStatus: 'none',
        seniorApproved: 0,
        seniorTotal: 0,
        agentChecked: 0,
        agentTotal: 0,
        openDirectionsCount: 0,
        rephrasedCommits: [],
        directions: [],
      }],
      attentionItems: [],
      accessState: 'granted',
    }
    const attempt = await findLatestVerifiedAttemptForTarget({repository: `${owner}/${repository}`,
      pullRequestNumber, baseSha, originalHeadSha: headSha})
    const workspace = attempt ? await readVerifiedWorkspace(attempt.id) : null
    if (workspace) {
      const stack = workspace.activeStack
      const progress = getReviewProgress(stack.commits)
      Object.assign(data.rounds[0], {activeStackId: stack.id, activeStackTitle: stack.title,
        activeStackGenerator: stack.generator, activeStackStatus: attempt?.activatedAt ? 'verified' : 'draft',
        changedUnits: stack.commits.length, seniorApproved: progress.humanApproved,
        seniorTotal: progress.humanTotal, agentChecked: progress.agentChecked, agentTotal: progress.agentTotal,
        rephrasedCommits: stack.commits.map((commit) => ({id: commit.id, sequence: commit.sequence,
          title: commit.title, level: commit.level === 'low' ? 'low' : 'high',
          status: commit.status === 'senior-approved' ? 'senior-approved'
            : commit.agentReview?.verdict === 'passed' || commit.status === 'agent-checked' ? 'agent-checked' : 'pending'}))})
    }
    return data
  } catch {
    return null
  }
}
