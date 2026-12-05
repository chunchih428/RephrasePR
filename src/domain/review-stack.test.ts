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
      humanApproved: 1,
      humanTotal: 6,
      humanComplete: false,
      seniorApproved: 1,
      seniorTotal: 4,
      seniorComplete: false,
      agentChecked: 1,
      agentTotal: 2,
      agentComplete: false,
      humanEscalations: 1,
      attention: 5,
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

  it('requires human approval even when every agent check passes', () => {
    const commits = fixtureWorkspace.activeStack.commits.map((commit) => ({
      ...commit,
      status: 'agent-checked' as const,
    }))
    expect(getReviewProgress(commits)).toMatchObject({humanApproved: 0, humanComplete: false, overallReady: false})
  })

  it.each(['failed', 'unavailable', 'passed'] as const)('preserves %s agent evidence after human approval without blocking completion', (verdict) => {
    const commits = fixtureWorkspace.activeStack.commits.map((commit) => ({
      ...commit, status: 'senior-approved' as const,
      agentReview: {verdict, model: 'fixture', summary: 'Reference evidence', reviewedAt: '2026-12-05T00:00:00Z'},
    }))
    expect(getReviewProgress(commits)).toMatchObject({
      humanApproved: 6, humanComplete: true, seniorComplete: true, humanEscalations: 0, overallReady: true,
    })
    expect(commits[0].agentReview.verdict).toBe(verdict)
  })

  it('does not label an empty stack ready', () => {
    expect(getReviewProgress([])).toMatchObject({humanTotal: 0, humanComplete: false, overallReady: false})
  })
})
