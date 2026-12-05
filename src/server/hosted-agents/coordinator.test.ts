import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({job: vi.fn(), task: vi.fn(), bundle: vi.fn(), submit: vi.fn(),
  status: vi.fn(), update: vi.fn(), evidence: vi.fn(), publish: vi.fn(), persist: vi.fn(), hydrate: vi.fn()}))
vi.mock('@/server/agent-tasks/fixture-runtime', () => ({getFixtureAgentTaskRuntime: () => ({
  store: {getTask: mocks.task}, service: {submitHostedResult: mocks.submit, getTaskStatus: mocks.status},
})}))
vi.mock('@/server/agent-tasks/http', () => ({requireAgentFixtureRuntime: (runtime: unknown) => runtime}))
vi.mock('@/server/reviewstack/database-persistence', () => ({
  hydratePersistedAgentTask: mocks.hydrate, persistAgentTaskProgress: mocks.persist,
}))
vi.mock('@/server/reviewstack/attempt-store', () => ({publishVerifiedAgentReviewEvidence: mocks.publish}))
vi.mock('./job-store', () => ({readHostedGenerationJob: mocks.job, readHostedGenerationOutput: mocks.bundle,
  readHostedAgentReview: mocks.evidence, updateHostedGenerationJob: mocks.update}))
import {reconcileHostedGeneration} from './coordinator'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.job.mockResolvedValue({stage: 'submitted'})
  mocks.task.mockReturnValue({attempts: [{attemptId: 'a'.repeat(32), state: 'verified'}]})
  mocks.evidence.mockResolvedValue({taskId: 'task-hosted', commits: []})
})
describe('hosted review evidence publication', () => {
  it('publishes trusted review evidence only after independent artifact verification', async () => {
    await reconcileHostedGeneration('task-hosted')
    expect(mocks.status).toHaveBeenCalled()
    expect(mocks.publish).toHaveBeenCalledWith('a'.repeat(32), {taskId: 'task-hosted', commits: []})
    expect(mocks.persist).toHaveBeenCalled()
  })
  it.each(['quarantined', 'validating', 'invalid'])('does not publish evidence on a %s result', async (state) => {
    mocks.task.mockReturnValue({attempts: [{attemptId: 'a'.repeat(32), state}]})
    await reconcileHostedGeneration('task-hosted')
    expect(mocks.publish).not.toHaveBeenCalled()
  })
  it('supports existing hosted jobs without review evidence', async () => {
    mocks.evidence.mockResolvedValue(null)
    await reconcileHostedGeneration('task-hosted')
    expect(mocks.publish).not.toHaveBeenCalled()
    expect(mocks.persist).toHaveBeenCalled()
  })
})
