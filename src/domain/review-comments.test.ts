import {describe, expect, it} from 'vitest'
import {normalizeOverallComment, normalizeReviewComments, validateReviewCommentTargets} from './review-comments'

const line = {scope: 'line' as const, body: ' Verify this ', filePath: 'src/file.ts',
  lineIndex: 0, lineKey: '0::1:addition', lineLabel: 'R1', side: 'right' as const,
  oldLine: null, newLine: 1, lineKind: 'addition' as const}
const files = [{path: line.filePath, lines: [{oldLine: null, newLine: 1, kind: 'addition' as const}]}]

describe('untrusted review comments', () => {
  it('normalizes file and line comments without trusting extra client fields', () => {
    expect(normalizeReviewComments([{scope: 'file', body: ' note ', filePath: ' src/file.ts ', approved: true}, line]))
      .toEqual([{scope: 'file', body: 'note', filePath: 'src/file.ts'}, {...line, body: 'Verify this'}])
    expect(() => validateReviewCommentTargets(normalizeReviewComments([line]), files)).not.toThrow()
    const deletion = {...line, lineKey: '0:4::deletion', lineLabel: 'L4', side: 'left' as const,
      oldLine: 4, newLine: null, lineKind: 'deletion' as const}
    expect(() => validateReviewCommentTargets([deletion], [{path: line.filePath,
      lines: [{oldLine: 4, newLine: null, kind: 'deletion'}]}])).not.toThrow()
    expect(() => validateReviewCommentTargets([{scope: 'file', body: 'note', filePath: line.filePath}], files)).not.toThrow()
  })

  it.each([null, {}, Array.from({length: 101}, () => line), [null], [[]], [{...line, body: 4}],
    [{...line, body: ' '}], [{...line, body: 'x'.repeat(10_001)}], [{...line, body: 'a\u0000b'}],
    [{...line, scope: 'commit'}], [{...line, lineIndex: -1}], [{...line, lineIndex: 0.5}],
    [{...line, lineKey: 'other'}], [{...line, lineLabel: 'R0x1'}], [{...line, side: 'both'}],
    [{...line, lineKind: 'script'}], [{...line, oldLine: 0}], [{...line, newLine: Number.MAX_SAFE_INTEGER + 1}],
    [{...line, oldLine: null, newLine: null}],
  ])('rejects invalid input case %#', (value) => {
    expect(() => normalizeReviewComments(value)).toThrow()
  })

  it.each([undefined, '', '/absolute', '../escape', 'src/../escape', 'src//file', 'src/./file',
    'src\\file', 'x'.repeat(4097), 'src/\u0000file'])('rejects unsafe file path case %#', (filePath) => {
    expect(() => normalizeReviewComments([{...line, filePath}])).toThrow()
  })

  it.each([{filePath: 'another.ts'}, {lineIndex: 1}, {lineKey: '0:1:1:context'}, {lineLabel: 'L1'},
    {side: 'left' as const}, {oldLine: 1}, {newLine: 2}, {lineKind: 'context' as const},
  ])('rejects a substituted immutable target case %#', (change) => {
    expect(() => validateReviewCommentTargets([{...line, ...change}], files)).toThrow()
  })

  it('bounds overall text while preserving ordinary Markdown as data', () => {
    for (const value of [undefined, null, '', ' ']) expect(normalizeOverallComment(value)).toBe('')
    expect(normalizeOverallComment(' **note**\nline ')).toBe('**note**\nline')
    for (const value of [3, 'x'.repeat(20_001), 'x\u0000y']) {
      expect(() => normalizeOverallComment(value)).toThrow()
    }
  })
})
