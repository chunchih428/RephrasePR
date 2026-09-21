import {describe, expect, it} from 'vitest'

import {FIXTURE_SESSION_TOKEN, fixturePullRequest, fixtureRepository} from '@/server/github/fixture/fixture-data'
import {createFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {importResultDto} from '@/server/github/dto'
import {
  connectionStateForProblem,
  mapImportResultDtoToOverview,
} from './github-view-model'

describe('GitHub API to UI view-model integration', () => {
  it('preserves exact SHA identity without inventing stack or review results', async () => {
    const runtime = createFixtureGitHubRuntime(() => new Date('2026-09-21T08:00:00.000Z'))
    const imported = await runtime.imports.importPullRequest(`Bearer ${FIXTURE_SESSION_TOKEN}`, {
      owner: fixtureRepository.owner,
      name: fixtureRepository.name,
      pullRequestNumber: fixturePullRequest.number,
    })

    const view = mapImportResultDtoToOverview(importResultDto(imported))

    expect(view.currentHeadSha).toBe(fixturePullRequest.head.sha)
    expect(view.baseSha).toBe(fixturePullRequest.base.sha)
    expect(view.rounds).toHaveLength(1)
    expect(view.rounds[0]).toMatchObject({
      headSha: fixturePullRequest.head.sha,
      baseSha: fixturePullRequest.base.sha,
      state: 'current',
      seniorTotal: 0,
      agentTotal: 0,
    })
    expect(view.pullRequest.activeStackStatus).toBe('none')
    expect(view.attentionItems).toEqual([])
  })

  it('maps authorization and rate failures to non-source UI states', () => {
    expect(connectionStateForProblem('AUTHENTICATION_REQUIRED')).toBe('disconnected')
    expect(connectionStateForProblem('REPOSITORY_ACCESS_DENIED')).toBe('access-denied')
    expect(connectionStateForProblem('GITHUB_RATE_LIMITED')).toBe('rate-limited')
    expect(connectionStateForProblem('GITHUB_UNAVAILABLE')).toBe('access-denied')
  })
})
