import {describe, expect, it} from 'vitest'

import {fixtureWorkspace} from '@/fixtures/workspace'
import {getChangedLineCount, getChangedLineStats, getReviewProgress} from './review-stack'

describe('review stack fixture', () => {
  it('keeps commit order contiguous', () => {
    expect(fixtureWorkspace.activeStack.commits.map((commit) => commit.sequence)).toEqual([
      1, 2, 3, 4, 5, 6,
    ])
  })

  it('reports human and agent progress separately', () => {
    expect(getReviewProgress(fixtureWorkspace.activeStack.commits)).toEqual({
      seniorApproved: 1,
      seniorTotal: 4,
      seniorComplete: false,
      agentChecked: 1,
      agentTotal: 2,
      agentComplete: false,
      humanEscalations: 1,
      attention: 4,
      overallReady: false,
    })
  })

  it('can complete Senior scope without claiming the workspace is ready', () => {
    const commits = fixtureWorkspace.activeStack.commits.map((commit) =>
      commit.level === 'low' ? commit : {...commit, status: 'senior-approved' as const},
    )

    expect(getReviewProgress(commits)).toMatchObject({
      seniorComplete: true,
      agentComplete: false,
      humanEscalations: 1,
      overallReady: false,
    })
  })

  it('derives changed lines from file evidence', () => {
    const commit = fixtureWorkspace.activeStack.commits[0]
    const additions = commit.files.reduce((total, file) => total + file.additions, 0)
    const deletions = commit.files.reduce((total, file) => total + file.deletions, 0)

    expect(getChangedLineStats(commit)).toEqual({
      additions,
      deletions,
      total: additions + deletions,
    })
    expect(getChangedLineCount(commit)).toBe(additions + deletions)
  })
})
