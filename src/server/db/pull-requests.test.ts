import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
  findRepository: vi.fn(),
}))

vi.mock('./prisma', () => ({
  prisma: {
    repository: {findUnique: mocks.findRepository},
  },
}))

import {getPullRequestsFromDb} from './pull-requests'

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
  beforeEach(() => vi.clearAllMocks())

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
})
