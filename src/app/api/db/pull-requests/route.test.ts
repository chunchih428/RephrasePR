import {beforeEach, describe, expect, it, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
  clear: vi.fn(),
  restore: vi.fn(),
  remove: vi.fn(),
  revokeTasks: vi.fn(),
  restoreTasks: vi.fn(),
  clearRounds: vi.fn(),
  list: vi.fn(),
}))

vi.mock('@/server/db/pull-requests', () => ({
  getPullRequestsFromDb: mocks.list,
  upsertPullRequestInDb: vi.fn(),
  deletePullRequestInDb: mocks.remove,
}))

vi.mock('@/server/reviewstack/attempt-store', () => ({
  clearValidationAttemptsForPullRequest: mocks.clear,
  restoreClearedValidationAttempts: mocks.restore,
}))

vi.mock('@/server/agent-tasks/fixture-runtime', () => ({
  getFixtureAgentTaskRuntime: () => ({
    store: {
      revokePullRequestTasks: mocks.revokeTasks,
      restoreRevokedTasks: mocks.restoreTasks,
      clearReviewRounds: mocks.clearRounds,
    },
  }),
}))

import {DELETE, GET} from './route'

describe('GET /api/db/pull-requests', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns the persisted summaries without manufacturing fixture state', async () => {
    mocks.list.mockResolvedValue([{number: 608}])

    const response = await GET(new Request(
      'http://localhost:3001/api/db/pull-requests?owner=onnxruntime&repo=onnxruntime-qnn',
    ))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({pullRequests: [{number: 608}]})
  })

  it('keeps a missing repository mirror distinct from an empty repository', async () => {
    mocks.list.mockResolvedValue(null)

    const response = await GET(new Request(
      'http://localhost:3001/api/db/pull-requests?owner=onnxruntime&repo=onnxruntime-qnn',
    ))

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      error: 'Repository mirror not found.',
    })
  })

  it('returns a safe retryable response when the database is unavailable', async () => {
    mocks.list.mockRejectedValue(new Error('private database host'))

    const response = await GET(new Request(
      'http://localhost:3001/api/db/pull-requests?owner=onnxruntime&repo=onnxruntime-qnn',
    ))

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'The pull request mirror is temporarily unavailable.',
    })
  })
})

function clearRequest(body: unknown, origin = 'http://localhost:3001') {
  return new Request('http://localhost:3001/api/db/pull-requests', {
    method: 'DELETE',
    headers: {'Content-Type': 'application/json', Origin: origin},
    body: JSON.stringify(body),
  })
}

describe('DELETE /api/db/pull-requests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.clear.mockResolvedValue([{attempt: {id: 'attempt-1'}}])
    mocks.remove.mockResolvedValue({
      deleted: true,
      clearedStackRevisions: 1,
      clearedReviewRoundIds: ['round-1'],
    })
    mocks.revokeTasks.mockReturnValue([{taskId: 'task-1', state: 'succeeded'}])
    mocks.restore.mockResolvedValue(undefined)
  })

  it('clears persisted attempts and the complete PR mirror before reporting success', async () => {
    const response = await DELETE(clearRequest({
      owner: 'onnxruntime',
      repo: 'onnxruntime-qnn',
      prNumber: 608,
    }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      success: true,
      prNumber: 608,
      deletedMirror: true,
      clearedStackRevisions: 1,
      clearedValidationAttempts: 1,
    })
    expect(response.headers.get('server-timing')).toMatch(
      /^attempt-store;dur=\d+\.\d, database;dur=\d+\.\d, total;dur=\d+\.\d$/,
    )
    expect(mocks.clear).toHaveBeenCalledWith({
      repository: 'onnxruntime/onnxruntime-qnn',
      pullRequestNumber: 608,
    })
    expect(mocks.remove).toHaveBeenCalledWith('onnxruntime', 'onnxruntime-qnn', 608)
    expect(mocks.clearRounds).toHaveBeenCalledWith(['round-1'])
    expect(mocks.restore).not.toHaveBeenCalled()
  })

  it('restores attempt visibility if the database transaction fails', async () => {
    mocks.remove.mockRejectedValue(new Error('private database detail'))
    const response = await DELETE(clearRequest({
      owner: 'onnxruntime',
      repo: 'onnxruntime-qnn',
      prNumber: 608,
    }))

    expect(response.status).toBe(500)
    expect(mocks.restore).toHaveBeenCalledWith([{attempt: {id: 'attempt-1'}}])
    expect(mocks.restoreTasks).toHaveBeenCalledWith([{taskId: 'task-1', state: 'succeeded'}])
    expect(JSON.stringify(await response.json())).not.toContain('private database detail')
  })

  it('rejects cross-origin and malformed clear requests before changing state', async () => {
    const crossOrigin = await DELETE(clearRequest({
      owner: 'onnxruntime',
      repo: 'onnxruntime-qnn',
      prNumber: 608,
    }, 'https://attacker.example'))
    const malformed = await DELETE(clearRequest({
      owner: 'onnxruntime',
      repo: 'onnxruntime-qnn',
      prNumber: 0,
    }))

    expect(crossOrigin.status).toBe(400)
    expect(malformed.status).toBe(400)
    expect(mocks.clear).not.toHaveBeenCalled()
    expect(mocks.remove).not.toHaveBeenCalled()
  })
})
