import {afterAll, describe, expect, it} from 'vitest'
import {loadEnvConfig} from '@next/env'

loadEnvConfig(process.cwd())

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
})
