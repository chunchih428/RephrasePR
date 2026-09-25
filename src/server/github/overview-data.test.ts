import {afterEach, describe, expect, it, vi} from 'vitest'

import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {createReviewStackGenerationTask} from '@/server/agent-tasks/actions'
import {loadPullRequestOverviewData} from './overview-data'

afterEach(() => vi.unstubAllGlobals())

describe('public pull-request overview fallback', () => {
  it('registers an exact Review Round without inventing an Active Stack', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 99399,
      number: 399,
      title: 'Add tier-based test architecture',
      state: 'closed',
      draft: false,
      merged_at: null,
      created_at: '2026-09-25T01:00:00.000Z',
      updated_at: '2026-09-25T02:00:00.000Z',
      user: {login: 'fixture-author', avatar_url: 'https://avatars.example/fixture'},
      base: {
        ref: 'main',
        sha: 'f8b1dce8c6e71c13c53b22e721f3d805d56f2688',
        repo: {id: 1142756808, private: false, default_branch: 'main'},
      },
      head: {ref: 'feature/tier-tests', sha: '84b714b9d6eced2a5754077005bec82b241e9c81'},
    }), {status: 200})))

    const data = await loadPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', '399')

    expect(data?.pullRequest).toMatchObject({
      number: 399,
      activeStackStatus: 'none',
      seniorApproved: 0,
      seniorTotal: 0,
    })
    expect(data?.pullRequest.activeStackId).toBeUndefined()
    expect(data?.rounds[0]).toMatchObject({
      headSha: '84b714b',
      activeStackStatus: 'none',
      rephrasedCommits: [],
    })

    const target = await getFixtureAgentTaskRuntime()?.targets.findReviewRound(data!.rounds[0]!.id)
    expect(target).toMatchObject({
      repository: {owner: 'onnxruntime', name: 'onnxruntime-qnn'},
      pullRequestNumber: 399,
      baseSha: 'f8b1dce8c6e71c13c53b22e721f3d805d56f2688',
      originalHeadSha: '84b714b9d6eced2a5754077005bec82b241e9c81',
    })

    const task = await createReviewStackGenerationTask({
      reviewRoundId: data!.rounds[0]!.id,
      idempotencyKey: 'public-pr-399-generate-0001',
    })
    expect(getFixtureAgentTaskRuntime()?.store.getTask(task.taskId)?.envelope).toMatchObject({
      pullRequestNumber: 399,
      reviewRoundId: data!.rounds[0]!.id,
      originalHeadSha: '84b714b9d6eced2a5754077005bec82b241e9c81',
    })
  })

  it('fails closed when GitHub returns malformed ref identity', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 99400,
      number: 400,
      title: 'Malformed pull request',
      updated_at: '2026-09-25T02:00:00.000Z',
      user: {login: 'fixture-author'},
      base: {ref: 'main', sha: 'not-a-sha'},
      head: {ref: 'feature/test', sha: '84b714b9d6eced2a5754077005bec82b241e9c81'},
    }), {status: 200})))

    await expect(loadPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', '400'))
      .resolves.toBeNull()
  })
})
