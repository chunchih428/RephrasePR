import {afterEach, describe, expect, it, vi} from 'vitest'

import type {DiffLine} from '@/domain/review-stack'
import {expandVerifiedDiffContext} from './actions'
import {findOmittedContextRange} from './context-expansion'

describe('verified diff context expansion', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('derives an unchanged omitted range from adjacent hunk boundaries', () => {
    const lines: DiffLine[] = [
      {oldLine: 29, newLine: 42, kind: 'context', content: 'before'},
      {oldLine: 45, newLine: 58, kind: 'context', content: 'after'},
    ]

    expect(findOmittedContextRange(lines, 0)).toEqual({
      oldStart: 30,
      newStart: 43,
      lineCount: 15,
    })
  })

  it('rejects additions, uneven ranges, and invalid indexes as expandable boundaries', () => {
    expect(findOmittedContextRange([
      {oldLine: null, newLine: 42, kind: 'addition', content: 'before'},
      {oldLine: 45, newLine: 58, kind: 'context', content: 'after'},
    ], 0)).toBeNull()
    expect(findOmittedContextRange([
      {oldLine: 29, newLine: 42, kind: 'context', content: 'before'},
      {oldLine: 44, newLine: 58, kind: 'context', content: 'after'},
    ], 0)).toBeNull()
    expect(findOmittedContextRange([], -1)).toBeNull()
  })

  it('fails closed without a local authenticated source boundary', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('REVIEW_STACK_DEPLOYMENT_TIER', 'production')

    await expect(expandVerifiedDiffContext('a'.repeat(32), {
      reframedCommitId: 'commit-3',
      filePath: 'src/example.ts',
      gapAfterLineIndex: 0,
    })).rejects.toThrow('authenticated source session')
  })
})
