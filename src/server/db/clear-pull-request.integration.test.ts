import {afterAll, describe, expect, it} from 'vitest'
import {randomUUID} from 'node:crypto'

const integrationEnabled =
  process.env.RUN_DATABASE_INTEGRATION === 'true' && Boolean(process.env.DATABASE_URL)
let database: typeof import('./prisma').prisma | null = null

describe.runIf(integrationEnabled)('clear pull request database block', () => {
  afterAll(async () => {
    await database?.$disconnect()
  })

  it('executes safely when the transaction target does not exist', async () => {
    const [{prisma}, {CLEAR_PULL_REQUEST_GRAPH_SQL}, {Prisma}] = await Promise.all([
      import('./prisma'),
      import('./pull-requests'),
      import('@/generated/prisma/client'),
    ])
    database = prisma
    await expect(prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw(Prisma.sql`
        SELECT set_config(
          'review_stack.clear_pull_request_id',
          ${'integration-nonexistent-pull-request'},
          true
        )
      `)
      await transaction.$executeRaw(Prisma.raw(CLEAR_PULL_REQUEST_GRAPH_SQL))
    }, {timeout: 60_000})).resolves.toBeUndefined()
  }, 70_000)

  it('returns a no-op result for a missing mirrored PR', async () => {
    const [{prisma}, {deletePullRequestInDb}] = await Promise.all([
      import('./prisma'),
      import('./pull-requests'),
    ])
    database = prisma

    await expect(deletePullRequestInDb(
      'onnxruntime',
      'onnxruntime-qnn',
      999_999_999,
    )).resolves.toEqual({
      deleted: false,
      clearedStackRevisions: 0,
      clearedReviewRoundIds: [],
    })
  }, 70_000)

  it('clears an approved active stack without deleting a neighboring PR or its shared artifact', async () => {
    const [{prisma}, {deletePullRequestInDb}] = await Promise.all([import('./prisma'), import('./pull-requests')])
    database = prisma
    const key = `integration-${randomUUID()}`
    const githubId = BigInt(Date.now())
    const installation = await prisma.gitHubInstallation.create({data: {
      githubInstallationId: githubId, githubAccountId: githubId, accountLogin: key,
      accountType: 'USER', repositorySelection: 'SELECTED',
    }})
    const repository = await prisma.repository.create({data: {installationId: installation.id,
      githubId, githubNodeId: key, owner: key, name: 'disposable-test', visibility: 'PUBLIC', defaultBranch: 'main'}})
    const artifact = await prisma.artifact.create({data: {repositoryId: repository.id, objectKey: key,
      checksum: 'a'.repeat(64), mediaType: 'text/plain', byteLength: BigInt(1), state: 'READY'}})
    const createPullRequest = (number: number) => prisma.pullRequest.create({data: {
      repositoryId: repository.id, githubId: githubId + BigInt(number), githubNodeId: `${key}-${number}`,
      githubNumber: number, title: 'Synthetic integration PR', authorLogin: 'fixture', state: 'OPEN',
      baseRefName: 'main', headRefName: 'test', latestBaseSha: 'a'.repeat(40), latestHeadSha: 'b'.repeat(40),
      githubCreatedAt: new Date(), githubUpdatedAt: new Date(), lastSyncedAt: new Date(),
      reviewRounds: {create: {baseSha: 'a'.repeat(40), originalHeadSha: 'b'.repeat(40),
        stackRevisions: {create: {revisionNumber: 1, title: 'Verified fixture', summary: 'Synthetic',
          generator: 'fixture', generatorVersion: '1', protocolVersion: '1.0', state: 'VERIFIED',
          commits: {create: {stableKey: 'unit', sequence: 1, title: 'Synthetic unit', purpose: 'test',
            orderingReason: 'test', level: 'HIGH', classificationReason: 'test', risk: 'high',
            dependencies: [], reviewQuestions: [], assumptions: [], confidence: 1, patchArtifactId: artifact.id}},
        }}}},
    }, include: {reviewRounds: {include: {stackRevisions: {include: {commits: true}}}}}})
    try {
      const target = await createPullRequest(1)
      const neighbor = await createPullRequest(2)
      const round = target.reviewRounds[0]
      const revision = round.stackRevisions[0]
      const commit = revision.commits[0]
      await prisma.activeStack.create({data: {reviewRoundId: round.id, stackRevisionId: revision.id, selectedBy: 'fixture'}})
      const state = await prisma.humanReviewState.create({data: {reviewRoundId: round.id,
        stackRevisionId: revision.id, reframedCommitId: commit.id, actorId: 'fixture', status: 'APPROVED', version: 1}})
      const event = await prisma.humanReviewEvent.create({data: {humanReviewStateId: state.id,
        reviewRoundId: round.id, stackRevisionId: revision.id, reframedCommitId: commit.id, actorId: 'fixture',
        routingVersion: 0, action: 'APPROVE', fromStatus: 'PENDING', toStatus: 'APPROVED',
        expectedVersion: 0, resultingVersion: 1, idempotencyKey: key, requestSha256: 'c'.repeat(64)}})
      await prisma.humanReviewState.update({where: {id: state.id}, data: {lastEventId: event.id}})
      expect(await deletePullRequestInDb(key, 'disposable-test', 1)).toEqual({deleted: true,
        clearedStackRevisions: 1, clearedReviewRoundIds: [round.id]})
      expect(await prisma.pullRequest.findUnique({where: {id: target.id}})).toBeNull()
      expect(await prisma.humanReviewEvent.findUnique({where: {id: event.id}})).toBeNull()
      expect(await prisma.pullRequest.findUnique({where: {id: neighbor.id}})).not.toBeNull()
      expect(await prisma.artifact.findUnique({where: {id: artifact.id}})).not.toBeNull()
      await deletePullRequestInDb(key, 'disposable-test', 2)
      expect(await prisma.artifact.findUnique({where: {id: artifact.id}})).toBeNull()
    } finally {
      await deletePullRequestInDb(key, 'disposable-test', 1)
      await deletePullRequestInDb(key, 'disposable-test', 2)
      await prisma.repository.delete({where: {id: repository.id}})
      await prisma.gitHubInstallation.delete({where: {id: installation.id}})
    }
  }, 70_000)
})
