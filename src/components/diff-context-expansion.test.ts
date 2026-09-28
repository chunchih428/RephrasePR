import {describe, expect, it} from 'vitest'

import type {DiffLine} from '@/domain/review-stack'
import {remainingHiddenContext, revealDiffContext} from './diff-context-expansion'

function contextLines(count: number): DiffLine[] {
  return Array.from({length: count}, (_, index) => ({
    oldLine: index + 1,
    newLine: index + 1,
    kind: 'context' as const,
    content: `  line ${index + 1}`,
  }))
}

describe('incremental diff context expansion', () => {
  it('reveals twenty lines at a time from either side without overlap', () => {
    const lines = contextLines(50)
    const upward = revealDiffContext(
      lines,
      {fromStart: 0, fromEnd: 0},
      'up',
      'lines',
      {beforeContent: '  changed();'},
    )
    expect(upward).toEqual({fromStart: 0, fromEnd: 20})
    expect(remainingHiddenContext(lines.length, upward)).toBe(30)

    const downward = revealDiffContext(
      lines,
      upward,
      'down',
      'lines',
      {beforeContent: '  changed();'},
    )
    expect(downward).toEqual({fromStart: 20, fromEnd: 20})
    expect(remainingHiddenContext(lines.length, downward)).toBe(10)

    expect(revealDiffContext(
      lines,
      downward,
      'down',
      'lines',
      {beforeContent: '  changed();'},
    )).toEqual({fromStart: 30, fromEnd: 20})
  })

  it('reveals upward through the function signature', () => {
    const lines = contextLines(60)
    lines[12] = {...lines[12], content: 'Status Session::Initialize('}
    const reveal = revealDiffContext(
      lines,
      {fromStart: 0, fromEnd: 0},
      'up',
      'function',
      {beforeContent: '  changed();'},
    )

    expect(reveal).toEqual({fromStart: 0, fromEnd: 48})
    expect(lines.length - reveal.fromEnd).toBe(12)
  })

  it('reveals downward through the function closing brace', () => {
    const lines = contextLines(60)
    lines[37] = {...lines[37], content: '}'}
    const reveal = revealDiffContext(
      lines,
      {fromStart: 0, fromEnd: 0},
      'down',
      'function',
      {beforeContent: '  changed();'},
    )

    expect(reveal).toEqual({fromStart: 38, fromEnd: 0})
    expect(lines[reveal.fromStart - 1]?.content).toBe('}')
  })
})
