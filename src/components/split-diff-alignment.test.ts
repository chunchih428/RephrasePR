import {describe, expect, it} from 'vitest'

import type {DiffLine} from '@/domain/review-stack'
import {alignSplitDiffLines} from './split-diff-alignment'

function line(kind: DiffLine['kind'], content: string, oldLine: number | null, newLine: number | null): DiffLine {
  return {kind, content, oldLine, newLine}
}

describe('split diff alignment', () => {
  it('places a small edit to a mostly repeated line side by side', () => {
    const rows = alignSplitDiffLines([
      line('deletion', '          fetch-depth: 0', 20, null),
      line('addition', '          fetch-depth: 1', null, 20),
    ])

    expect(rows).toHaveLength(1)
    expect(rows[0].left?.line.content).toContain('fetch-depth: 0')
    expect(rows[0].right?.line.content).toContain('fetch-depth: 1')
  })

  it('keeps inserted setup lines above the similar replacement they precede', () => {
    const rows = alignSplitDiffLines([
      line('deletion', 'if ! changed=$(git diff --name-only "origin/${base_ref}...HEAD"); then', 39, null),
      line('deletion', '  echo "git diff against origin/${base_ref} failed"', 40, null),
      line('addition', 'base_sha="${{ github.event.pull_request.base.sha }}"', null, 38),
      line('addition', 'if [ -z "${base_sha}" ]; then', null, 39),
      line('addition', '  exit 1', null, 41),
      line('addition', 'fi', null, 42),
      line('addition', 'if ! changed=$(git diff --name-only "${base_sha}" HEAD); then', null, 46),
      line('addition', '  echo "git diff against ${base_ref} (${base_sha}) failed"', null, 47),
    ])

    const condition = rows.find((row) => row.left?.line.oldLine === 39)
    const message = rows.find((row) => row.left?.line.oldLine === 40)
    expect(condition?.right?.line.newLine).toBe(46)
    expect(message?.right?.line.newLine).toBe(47)
    expect(rows.filter((row) => row.left === null)).toHaveLength(4)
  })

  it('renders unchanged context on both sides and unrelated changes independently', () => {
    const rows = alignSplitDiffLines([
      line('context', 'before', 1, 1),
      line('deletion', 'completely old behavior', 2, null),
      line('addition', 'new_api_call();', null, 2),
      line('context', 'after', 3, 3),
    ])

    expect(rows[0].left).toBe(rows[0].right)
    expect(rows[1]).toMatchObject({left: expect.anything(), right: null})
    expect(rows[2]).toMatchObject({left: null, right: expect.anything()})
    expect(rows[3].left).toBe(rows[3].right)
  })
})
