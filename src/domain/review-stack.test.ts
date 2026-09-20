import {describe, expect, it} from 'vitest'

import {fixtureWorkspace} from '@/fixtures/workspace'
import {getChangedLineCount, getReviewProgress} from './review-stack'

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
      agentChecked: 1,
      agentTotal: 2,
      attention: 4,
    })
  })

  it('derives changed lines from file evidence', () => {
    expect(getChangedLineCount(fixtureWorkspace.activeStack.commits[0])).toBe(76)
  })
})
