import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({enabled: vi.fn(), summaries: vi.fn(), repository: vi.fn(),
  rounds: vi.fn(), evidence: vi.fn(), register: vi.fn()}))
vi.mock('@/server/reviewstack/database-persistence', () => ({durableReviewStackPersistenceEnabled: mocks.enabled}))
vi.mock('./pull-requests', () => ({getPullRequestsFromDb: mocks.summaries}))
vi.mock('./prisma', () => ({prisma: {repository: {findUnique: mocks.repository}, reviewRound: {findMany: mocks.rounds}}}))
vi.mock('@/server/reviewstack/attempt-store', () => ({readVerifiedAgentReviewEvidence: mocks.evidence}))
vi.mock('@/server/github/fixture/dynamic-round-registry', () => ({registerDynamicReviewRound: mocks.register}))
import {getPersistedPullRequestOverview} from './pull-request-overview'

const summary = {number: 745, title: 'QNN enhancements', author: 'author', baseBranch: 'release',
  headSha: 'b'.repeat(40), baseSha: 'a'.repeat(40)}
const revision = {id: 'c'.repeat(32), title: 'Existing review stack', generator: 'fixture generator',
  commits: [{stableKey: 'unit-one', sequence: 1, title: 'Existing commit', level: 'HIGH', risk: 'MEDIUM',
    humanReviewStates: [], agentCheckState: null}]}
const current = {id: 'round-current', createdAt: new Date('2026-10-10T00:00:00.000Z'),
  originalHeadSha: summary.headSha, baseSha: summary.baseSha,
  activeStack: {stackRevisionId: revision.id}, stackRevisions: [revision]}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.enabled.mockReturnValue(true)
  mocks.repository.mockResolvedValue({visibility: 'PUBLIC', defaultBranch: 'main'})
  mocks.summaries.mockResolvedValue([summary])
  mocks.rounds.mockResolvedValue([current])
  mocks.evidence.mockResolvedValue(null)
})

describe('persisted PR overview', () => {
  it('shows the existing verified active stack and registers the exact round for regeneration', async () => {
    const overview = await getPersistedPullRequestOverview('onnxruntime', 'onnxruntime-qnn', 745)
    expect(overview?.rounds[0]).toMatchObject({id: current.id, activeStackId: revision.id,
      activeStackStatus: 'verified', activeStackTitle: revision.title, seniorApproved: 0, seniorTotal: 1})
    expect(overview?.repository.defaultBranch).toBe('main')
    expect(mocks.register).toHaveBeenCalledWith(expect.objectContaining({reviewRoundId: current.id,
      baseSha: summary.baseSha, originalHeadSha: summary.headSha}))
  })
  it('keeps historical SHA versions separate and labels unselected verified revisions as drafts', async () => {
    mocks.rounds.mockResolvedValue([current, {...current, id: 'round-old', originalHeadSha: 'd'.repeat(40),
      baseSha: 'e'.repeat(40), activeStack: null}])
    const overview = await getPersistedPullRequestOverview('onnxruntime', 'onnxruntime-qnn', 745)
    expect(overview?.rounds[0].state).toBe('current')
    expect(overview?.rounds[1]).toMatchObject({state: 'historical', headSha: 'ddddddd',
      activeStackId: revision.id, activeStackStatus: 'draft'})
  })
  it('shows independent passing medium-risk evidence without human approval', async () => {
    mocks.evidence.mockResolvedValue({commits: [{id: 'unit-one', verdict: 'passed'}]})
    const overview = await getPersistedPullRequestOverview('onnxruntime', 'onnxruntime-qnn', 745)
    expect(overview?.rounds[0]).toMatchObject({seniorApproved: 0, agentChecked: 1, agentTotal: 1})
  })
  it('does not label an older SHA pair current when GitHub has moved to a new head', async () => {
    const overview = await getPersistedPullRequestOverview('onnxruntime', 'onnxruntime-qnn', 745, {
      roundId: 'round-new', pullRequest: {headSha: 'f'.repeat(40), baseSha: summary.baseSha,
        title: 'Latest title', state: 'merged', isDraft: false, baseBranch: 'main', headBranch: 'feature',
        updatedAt: '2026-10-10T01:00:00.000Z'},
    })
    expect(overview?.pullRequest.state).toBe('merged')
    expect(overview?.rounds[0]).toMatchObject({id: 'round-new', state: 'current', activeStackStatus: 'none'})
    expect(overview?.rounds[0].activeStackId).toBeUndefined()
    expect(overview?.rounds[1]).toMatchObject({state: 'historical', activeStackId: revision.id})
  })
  it('does not disclose cached private repository data through this unauthenticated fallback', async () => {
    mocks.repository.mockResolvedValue({visibility: 'PRIVATE', defaultBranch: 'main'})
    expect(await getPersistedPullRequestOverview('private-owner', 'private-repo', 745)).toBeNull()
    expect(mocks.summaries).not.toHaveBeenCalled()
    expect(mocks.rounds).not.toHaveBeenCalled()
  })
  it('does not require a database in fixture mode', async () => {
    mocks.enabled.mockReturnValue(false)
    expect(await getPersistedPullRequestOverview('onnxruntime', 'onnxruntime-qnn', 745)).toBeNull()
    expect(mocks.repository).not.toHaveBeenCalled()
  })
})
