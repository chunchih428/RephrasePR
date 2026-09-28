import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
  findRepository: vi.fn(),
  transaction: vi.fn(),
  tx: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    repository: {findUnique: vi.fn()},
    humanReviewState: {updateMany: vi.fn(), deleteMany: vi.fn()},
    humanReviewEvent: {deleteMany: vi.fn()},
    classificationOverrideState: {updateMany: vi.fn(), deleteMany: vi.fn()},
    classificationOverride: {deleteMany: vi.fn()},
    agentCheckState: {updateMany: vi.fn(), deleteMany: vi.fn()},
    agentCheck: {updateMany: vi.fn(), deleteMany: vi.fn()},
    activeStack: {deleteMany: vi.fn()},
    stackActivationEvent: {deleteMany: vi.fn()},
    stackRevision: {updateMany: vi.fn()},
    backgroundJob: {deleteMany: vi.fn()},
    agentResultAttempt: {deleteMany: vi.fn()},
    agentTask: {deleteMany: vi.fn()},
    pullRequest: {delete: vi.fn()},
    artifact: {deleteMany: vi.fn()},
  },
}))

vi.mock('./prisma', () => ({
  prisma: {
    repository: {findUnique: mocks.findRepository},
    $transaction: mocks.transaction,
  },
}))

import {deletePullRequestInDb, getPullRequestsFromDb} from './pull-requests'

const pullRequest = {
  githubNumber: 608,
  title: 'QNN change',
  authorLogin: 'reviewer',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'main',
  headRefName: 'feature',
  latestBaseSha: 'a'.repeat(40),
  latestHeadSha: 'b'.repeat(40),
  githubUpdatedAt: new Date('2026-09-28T00:00:00.000Z'),
  githubCreatedAt: new Date('2026-09-27T00:00:00.000Z'),
  reviewRounds: [],
}

describe('database pull request summaries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.transaction.mockImplementation(async (callback: (transaction: typeof mocks.tx) => unknown) =>
      callback(mocks.tx),
    )
    for (const model of Object.values(mocks.tx)) {
      if (typeof model === 'function') {
        model.mockResolvedValue([])
        continue
      }
      for (const operation of Object.values(model)) operation.mockResolvedValue({count: 1})
    }
  })

  it('does not fabricate an Active Stack for a newly created PR', async () => {
    mocks.findRepository.mockResolvedValue({pullRequests: [pullRequest]})

    const [result] = await getPullRequestsFromDb('onnxruntime', 'onnxruntime-qnn') ?? []

    expect(result.activeStackStatus).toBe('none')
    expect(result.activeStackId).toBeUndefined()
    expect(result.activeStackTitle).toBeUndefined()
    expect(result.roundCount).toBe(0)
    expect(result.seniorTotal).toBe(0)
    expect(result.agentTotal).toBe(0)
  })

  it('derives Stack and review progress only from the exact current round', async () => {
    mocks.findRepository.mockResolvedValue({
      pullRequests: [{
        ...pullRequest,
        reviewRounds: [{
          id: 'round-current',
          baseSha: pullRequest.latestBaseSha,
          originalHeadSha: pullRequest.latestHeadSha,
          activeStack: {
            stackRevision: {
              id: 'stack-current',
              title: 'Verified stack',
              state: 'VERIFIED',
              commits: [
                {level: 'HIGH', humanReviewStates: [{status: 'APPROVED'}], agentCheckState: null},
                {
                  level: 'LOW',
                  humanReviewStates: [],
                  agentCheckState: {currentAgentCheck: {verdict: 'PASSED'}},
                },
              ],
            },
          },
        }],
      }],
    })

    const [result] = await getPullRequestsFromDb('onnxruntime', 'onnxruntime-qnn') ?? []

    expect(result).toMatchObject({
      activeRoundId: 'round-current',
      activeStackId: 'stack-current',
      activeStackTitle: 'Verified stack',
      activeStackStatus: 'verified',
      seniorApproved: 1,
      seniorTotal: 1,
      agentChecked: 1,
      agentTotal: 1,
    })
  })

  it('loads the clear graph once and lets the PR cascade remove owned review data', async () => {
    mocks.tx.$queryRaw.mockResolvedValue([{
      id: 'pr-608',
      roundIds: ['round-1'],
      revisionCount: 1,
      configuredTarget: 'pr-608',
    }])

    const result = await deletePullRequestInDb('onnxruntime', 'onnxruntime-qnn', 608)

    expect(result).toEqual({
      deleted: true,
      clearedStackRevisions: 1,
      clearedReviewRoundIds: ['round-1'],
    })
    expect(mocks.tx.$queryRaw).toHaveBeenCalledTimes(1)
    expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(1)
  })
})
