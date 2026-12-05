import {Prisma} from '@/generated/prisma/client'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import type {GitHubPullRequestSummary, PullRequestState} from '@/fixtures/github/types'
import {prisma} from './prisma'
import {readVerifiedAgentReviewEvidence} from '@/server/reviewstack/attempt-store'

export async function getPullRequestsFromDb(
  owner: string,
  repo: string,
): Promise<GitHubPullRequestSummary[] | null> {
  const repository = await prisma.repository.findUnique({
    relationLoadStrategy: 'join',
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
                          stableKey: true,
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

  return Promise.all(repository.pullRequests.map(async (pullRequest) => {
    const state = pullRequest.state.toLowerCase() as PullRequestState
    const activeRound = pullRequest.reviewRounds.find((round) =>
      round.baseSha === pullRequest.latestBaseSha &&
      round.originalHeadSha === pullRequest.latestHeadSha,
    )
    const activeRevision = activeRound?.activeStack?.stackRevision
    const commits = activeRevision?.commits ?? []
    const evidence = activeRevision && /^[a-f0-9]{32}$/.test(activeRevision.id)
      ? await readVerifiedAgentReviewEvidence(activeRevision.id) : null
    const approvalCommits = commits
    const agentCommits = commits.filter((commit) => commit.level === 'LOW' ||
      evidence?.commits.some((entry) => entry.id === commit.stableKey))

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
        evidence?.commits.some((entry) => entry.id === commit.stableKey && entry.verdict === 'passed') ||
        commit.agentCheckState?.currentAgentCheck?.verdict === 'PASSED',
      ).length,
      agentTotal: agentCommits.length,
      openDirectionsCount: 0,
      updatedAt: pullRequest.githubUpdatedAt.toISOString(),
      createdAt: pullRequest.githubCreatedAt.toISOString(),
      assignedToUser: false,
    }
  }))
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

// This SQL is intentionally static. Never interpolate identifiers or request data into it;
// the target is carried through a parameterized transaction-local setting below.
export const CLEAR_PULL_REQUEST_GRAPH_SQL = `
DO $clear_pull_request$
DECLARE
  target_pull_request_id text := current_setting('review_stack.clear_pull_request_id', true);
  artifact_ids text[];
BEGIN
  IF target_pull_request_id IS NULL OR target_pull_request_id = '' THEN
    RAISE EXCEPTION 'clear pull request target is missing';
  END IF;

  SELECT array_remove(array_agg(DISTINCT artifact_id), NULL)
  INTO artifact_ids
  FROM (
    SELECT commit."patchArtifactId" AS artifact_id
    FROM "ReframedCommit" commit
    JOIN "StackRevision" revision ON revision.id = commit."stackRevisionId"
    JOIN "ReviewRound" round ON round.id = revision."reviewRoundId"
    WHERE round."pullRequestId" = target_pull_request_id
    UNION ALL
    SELECT attempt."resultArtifactId"
    FROM "AgentResultAttempt" attempt
    JOIN "AgentTask" task ON task.id = attempt."taskId"
    WHERE task."pullRequestId" = target_pull_request_id
    UNION ALL
    SELECT attempt."bundleArtifactId"
    FROM "ReviewStackValidationAttempt" attempt
    JOIN "ReviewRound" round ON round.id = attempt."reviewRoundId"
    WHERE round."pullRequestId" = target_pull_request_id
    UNION ALL
    SELECT agent_check."evidenceArtifactId"
    FROM "AgentCheck" agent_check
    JOIN "ReviewRound" round ON round.id = agent_check."reviewRoundId"
    WHERE round."pullRequestId" = target_pull_request_id
  ) referenced_artifacts;

  UPDATE "HumanReviewState" SET "lastEventId" = NULL
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "HumanReviewEvent"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "HumanReviewState"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);

  UPDATE "ClassificationOverrideState" SET "latestOverrideId" = NULL
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "ClassificationOverride"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "ClassificationOverrideState"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);

  UPDATE "AgentCheckState" SET "currentAgentCheckId" = NULL
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  UPDATE "AgentCheck" SET "supersedesId" = NULL
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "AgentCheck"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "AgentCheckState"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);

  DELETE FROM "ActiveStack"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "StackActivationEvent"
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);
  UPDATE "StackRevision" SET "taskId" = NULL, "validationAttemptId" = NULL
  WHERE "reviewRoundId" IN (SELECT id FROM "ReviewRound" WHERE "pullRequestId" = target_pull_request_id);

  DELETE FROM "BackgroundJob"
  WHERE "idempotencyKey" IN (SELECT id FROM "AgentTask" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "AgentResultAttempt"
  WHERE "taskId" IN (SELECT id FROM "AgentTask" WHERE "pullRequestId" = target_pull_request_id);
  DELETE FROM "AgentTask" WHERE "pullRequestId" = target_pull_request_id;

  DELETE FROM "PullRequest" WHERE id = target_pull_request_id;

  DELETE FROM "Artifact" artifact
  WHERE artifact.id = ANY(coalesce(artifact_ids, ARRAY[]::text[]))
    AND NOT EXISTS (
      SELECT 1 FROM "ReviewStackValidationAttempt" attempt
      WHERE attempt."bundleArtifactId" = artifact.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM "AgentResultAttempt" attempt
      WHERE attempt."resultArtifactId" = artifact.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM "ReframedCommit" commit
      WHERE commit."patchArtifactId" = artifact.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM "AgentCheck" agent_check
      WHERE agent_check."evidenceArtifactId" = artifact.id
    );
END
$clear_pull_request$;
`

export async function deletePullRequestInDb(
  owner: string,
  repo: string,
  prNumber: number,
) {
  return prisma.$transaction(async (transaction) => {
    const targets = await transaction.$queryRaw<Array<{
      id: string
      roundIds: string[]
      revisionCount: number
      configuredTarget: string
    }>>`
      SELECT
        pull_request.id,
        coalesce(
          array_agg(DISTINCT review_round.id)
            FILTER (WHERE review_round.id IS NOT NULL),
          ARRAY[]::text[]
        ) AS "roundIds",
        count(DISTINCT stack_revision.id)::integer AS "revisionCount",
        set_config(
          'review_stack.clear_pull_request_id',
          pull_request.id,
          true
        ) AS "configuredTarget"
      FROM "Repository" repository
      JOIN "PullRequest" pull_request
        ON pull_request."repositoryId" = repository.id
      LEFT JOIN "ReviewRound" review_round
        ON review_round."pullRequestId" = pull_request.id
      LEFT JOIN "StackRevision" stack_revision
        ON stack_revision."reviewRoundId" = review_round.id
      WHERE repository.owner = ${owner}
        AND repository.name = ${repo}
        AND pull_request."githubNumber" = ${prNumber}
      GROUP BY pull_request.id
      LIMIT 1
    `
    const target = targets[0]
    if (!target) {
      return {deleted: false, clearedStackRevisions: 0, clearedReviewRoundIds: [] as string[]}
    }

    await transaction.$executeRaw(Prisma.raw(CLEAR_PULL_REQUEST_GRAPH_SQL))

    return {
      deleted: true,
      clearedStackRevisions: target.revisionCount,
      clearedReviewRoundIds: target.roundIds,
    }
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 60_000,
  })
}
