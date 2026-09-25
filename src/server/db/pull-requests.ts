import {prisma} from './prisma'
import type {PullRequest} from '@/generated/prisma'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import type {GitHubPullRequestSummary, PullRequestState} from '@/fixtures/github/types'

export async function getPullRequestsFromDb(
  owner: string,
  repo: string,
): Promise<GitHubPullRequestSummary[] | null> {
  try {
    const repository = await prisma.repository.findUnique({
      where: {
        owner_name: {
          owner,
          name: repo,
        },
      },
      include: {
        pullRequests: {
          orderBy: {
            githubNumber: 'desc',
          },
        },
      },
    })

    if (!repository) return null

    return repository.pullRequests.map((pr: PullRequest) => {
      const state = pr.state.toLowerCase() as PullRequestState
      return {
        number: pr.githubNumber,
        title: pr.title,
        author: pr.authorLogin,
        authorAvatarUrl: createSvgAvatar(
          (pr.authorLogin || 'PR').slice(0, 2).toUpperCase(),
          '#0969da',
        ),
        state,
        isDraft: pr.isDraft,
        baseBranch: pr.baseRefName,
        headBranch: pr.headRefName,
        baseSha: pr.latestBaseSha,
        headSha: pr.latestHeadSha,
        roundCount: 1,
        activeRoundId: `round-${pr.latestHeadSha.slice(0, 7)}`,
        activeStackId: `stack-pr-${pr.githubNumber}`,
        activeStackTitle: `${pr.title.slice(0, 30)} · revision 1`,
        activeStackStatus: 'verified',
        freshness: 'current',
        seniorApproved: 1,
        seniorTotal: 1,
        agentChecked: 1,
        agentTotal: 1,
        openDirectionsCount: 0,
        updatedAt: pr.githubUpdatedAt.toISOString(),
        createdAt: pr.githubCreatedAt.toISOString(),
        assignedToUser: false,
      }
    })
  } catch (error) {
    console.error('Error fetching pull requests from DB:', error)
    return null
  }
}

export async function upsertPullRequestInDb(
  owner: string,
  repo: string,
  prSummary: GitHubPullRequestSummary,
) {
  const repository = await prisma.repository.findUnique({
    where: {
      owner_name: {
        owner,
        name: repo,
      },
    },
  })

  if (!repository) {
    throw new Error(`Repository ${owner}/${repo} not found in database`)
  }

  const stateEnum = prSummary.state.toUpperCase() as 'OPEN' | 'CLOSED' | 'MERGED'

  return prisma.pullRequest.upsert({
    where: {
      repositoryId_githubNumber: {
        repositoryId: repository.id,
        githubNumber: prSummary.number,
      },
    },
    update: {
      title: prSummary.title,
      authorLogin: prSummary.author,
      state: stateEnum,
      baseRefName: prSummary.baseBranch,
      latestBaseSha: prSummary.baseSha,
      headRefName: prSummary.headBranch,
      latestHeadSha: prSummary.headSha,
      githubUpdatedAt: new Date(prSummary.updatedAt),
    },
    create: {
      repositoryId: repository.id,
      githubId: BigInt(Date.now()),
      githubNodeId: `PR_${repository.id}_${prSummary.number}`,
      githubNumber: prSummary.number,
      title: prSummary.title,
      authorLogin: prSummary.author,
      state: stateEnum,
      baseRefName: prSummary.baseBranch,
      latestBaseSha: prSummary.baseSha,
      headRefName: prSummary.headBranch,
      latestHeadSha: prSummary.headSha,
      githubCreatedAt: new Date(prSummary.createdAt || prSummary.updatedAt),
      githubUpdatedAt: new Date(prSummary.updatedAt),
      lastSyncedAt: new Date(),
    },
  })
}

export async function deletePullRequestInDb(
  owner: string,
  repo: string,
  prNumber: number,
) {
  const repository = await prisma.repository.findUnique({
    where: {
      owner_name: {
        owner,
        name: repo,
      },
    },
  })

  if (!repository) return null

  return prisma.pullRequest.deleteMany({
    where: {
      repositoryId: repository.id,
      githubNumber: prNumber,
    },
  })
}
