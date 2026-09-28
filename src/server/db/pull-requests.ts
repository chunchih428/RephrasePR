import {Prisma} from '@/generated/prisma'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import type {GitHubPullRequestSummary, PullRequestState} from '@/fixtures/github/types'
import {prisma} from './prisma'

export async function getPullRequestsFromDb(
  owner: string,
  repo: string,
): Promise<GitHubPullRequestSummary[] | null> {
  try {
    const repository = await prisma.repository.findUnique({
      where: {owner_name: {owner, name: repo}},
      include: {
        pullRequests: {
          orderBy: {githubNumber: 'desc'},
          include: {
            reviewRounds: {
              orderBy: {createdAt: 'desc'},
              select: {
                id: true,
                baseSha: true,
                originalHeadSha: true,
                activeStack: {
                  select: {
                    stackRevision: {
                      select: {
                        id: true,
                        title: true,
                        state: true,
                        commits: {
                          select: {
                            level: true,
                            humanReviewStates: {
                              where: {status: 'APPROVED'},
                              select: {status: true},
                              take: 1,
                            },
                            agentCheckState: {
                              include: {currentAgentCheck: {select: {verdict: true}}},
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!repository) return null

    return repository.pullRequests.map((pullRequest) => {
      const state = pullRequest.state.toLowerCase() as PullRequestState
      const activeRound = pullRequest.reviewRounds.find((round) =>
        round.baseSha === pullRequest.latestBaseSha &&
        round.originalHeadSha === pullRequest.latestHeadSha,
      )
      const activeRevision = activeRound?.activeStack?.stackRevision
      const commits = activeRevision?.commits ?? []
      const approvalCommits = commits.filter((commit) => commit.level !== 'LOW')
      const agentCommits = commits.filter((commit) => commit.level === 'LOW')

      return {
        number: pullRequest.githubNumber,
        title: pullRequest.title,
        author: pullRequest.authorLogin,
        authorAvatarUrl: createSvgAvatar(
          (pullRequest.authorLogin || 'PR').slice(0, 2).toUpperCase(),
          '#0969da',
        ),
        state,
        isDraft: pullRequest.isDraft,
        baseBranch: pullRequest.baseRefName,
        headBranch: pullRequest.headRefName,
        baseSha: pullRequest.latestBaseSha,
        headSha: pullRequest.latestHeadSha,
        roundCount: pullRequest.reviewRounds.length,
        activeRoundId: activeRound?.id,
        activeStackId: activeRevision?.id,
        activeStackTitle: activeRevision?.title,
        activeStackStatus: activeRevision?.state === 'VERIFIED' ? 'verified' : 'none',
        freshness: 'current',
        seniorApproved: approvalCommits.filter((commit) =>
          commit.humanReviewStates.some((review) => review.status === 'APPROVED'),
        ).length,
        seniorTotal: approvalCommits.length,
        agentChecked: agentCommits.filter((commit) =>
          commit.agentCheckState?.currentAgentCheck?.verdict === 'PASSED',
        ).length,
        agentTotal: agentCommits.length,
        openDirectionsCount: 0,
        updatedAt: pullRequest.githubUpdatedAt.toISOString(),
        createdAt: pullRequest.githubCreatedAt.toISOString(),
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
    where: {owner_name: {owner, name: repo}},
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
  return prisma.$transaction(async (transaction) => {
    const repository = await transaction.repository.findUnique({
      where: {owner_name: {owner, name: repo}},
      select: {id: true},
    })
    if (!repository) {
      return {deleted: false, clearedStackRevisions: 0, clearedReviewRoundIds: [] as string[]}
    }

    const pullRequest = await transaction.pullRequest.findUnique({
      where: {
        repositoryId_githubNumber: {
          repositoryId: repository.id,
          githubNumber: prNumber,
        },
      },
      select: {id: true},
    })
    if (!pullRequest) {
      return {deleted: false, clearedStackRevisions: 0, clearedReviewRoundIds: [] as string[]}
    }

    const rounds = await transaction.reviewRound.findMany({
      where: {pullRequestId: pullRequest.id},
      select: {id: true},
    })
    const roundIds = rounds.map((round) => round.id)
    const revisions = await transaction.stackRevision.findMany({
      where: {reviewRoundId: {in: roundIds}},
      select: {id: true},
    })
    const revisionIds = revisions.map((revision) => revision.id)
    const commits = await transaction.reframedCommit.findMany({
      where: {stackRevisionId: {in: revisionIds}},
      select: {id: true, patchArtifactId: true},
    })
    const tasks = await transaction.agentTask.findMany({
      where: {pullRequestId: pullRequest.id},
      select: {id: true},
    })
    const taskIds = tasks.map((task) => task.id)
    const resultAttempts = await transaction.agentResultAttempt.findMany({
      where: {taskId: {in: taskIds}},
      select: {resultArtifactId: true},
    })
    const validationAttempts = await transaction.reviewStackValidationAttempt.findMany({
      where: {reviewRoundId: {in: roundIds}},
      select: {bundleArtifactId: true},
    })
    const checks = await transaction.agentCheck.findMany({
      where: {reviewRoundId: {in: roundIds}},
      select: {evidenceArtifactId: true},
    })

    await transaction.humanReviewState.updateMany({
      where: {reviewRoundId: {in: roundIds}},
      data: {lastEventId: null},
    })
    await transaction.humanReviewEvent.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.humanReviewState.deleteMany({where: {reviewRoundId: {in: roundIds}}})

    await transaction.classificationOverrideState.updateMany({
      where: {reviewRoundId: {in: roundIds}},
      data: {latestOverrideId: null},
    })
    await transaction.classificationOverride.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.classificationOverrideState.deleteMany({where: {reviewRoundId: {in: roundIds}}})

    await transaction.agentCheckState.updateMany({
      where: {reviewRoundId: {in: roundIds}},
      data: {currentAgentCheckId: null},
    })
    await transaction.agentCheck.updateMany({
      where: {reviewRoundId: {in: roundIds}},
      data: {supersedesId: null},
    })
    await transaction.agentCheck.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.agentCheckState.deleteMany({where: {reviewRoundId: {in: roundIds}}})

    await transaction.activeStack.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.stackActivationEvent.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.stackRevision.updateMany({
      where: {id: {in: revisionIds}},
      data: {taskId: null, validationAttemptId: null},
    })
    await transaction.backgroundJob.deleteMany({where: {idempotencyKey: {in: taskIds}}})
    await transaction.agentResultAttempt.deleteMany({where: {taskId: {in: taskIds}}})
    await transaction.agentTask.deleteMany({where: {id: {in: taskIds}}})
    await transaction.reframedCommit.deleteMany({where: {id: {in: commits.map((commit) => commit.id)}}})
    await transaction.stackRevision.deleteMany({where: {id: {in: revisionIds}}})
    await transaction.reviewStackValidationAttempt.deleteMany({where: {reviewRoundId: {in: roundIds}}})
    await transaction.reviewRound.deleteMany({where: {id: {in: roundIds}}})
    await transaction.pullRequest.delete({where: {id: pullRequest.id}})

    const artifactIds = new Set([
      ...commits.map((commit) => commit.patchArtifactId),
      ...resultAttempts.map((attempt) => attempt.resultArtifactId),
      ...validationAttempts.map((attempt) => attempt.bundleArtifactId),
      ...checks.map((check) => check.evidenceArtifactId),
    ].filter((id): id is string => id !== null))
    if (artifactIds.size > 0) {
      await transaction.artifact.deleteMany({
        where: {
          id: {in: [...artifactIds]},
          validationAttempts: {none: {}},
          agentResultAttempts: {none: {}},
          commitPatches: {none: {}},
          agentCheckEvidence: {none: {}},
        },
      })
    }

    return {
      deleted: true,
      clearedStackRevisions: revisionIds.length,
      clearedReviewRoundIds: roundIds,
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 60_000,
  })
}
