import {HostedGenerationError} from './errors'
import type {HostedSourceSegment} from './types'

interface InternalSegment extends HostedSourceSegment {
  readonly order: number
  readonly header: string
  readonly body: string
  readonly wholeFile: boolean
}

function lineStats(body: string) {
  const lines = body.split('\n')
  return {
    additions: lines.filter((line) => line.startsWith('+') && !line.startsWith('+++')).length,
    deletions: lines.filter((line) => line.startsWith('-') && !line.startsWith('---')).length,
  }
}

function fileBlocks(unifiedDiff: string) {
  const starts = [...unifiedDiff.matchAll(/^diff --git /gm)].map((match) => match.index)
  return starts.map((start, index) => {
    const end = starts[index + 1] ?? unifiedDiff.length
    const block = unifiedDiff.slice(start, end)
    return block.endsWith('\n') ? block : `${block}\n`
  })
}

function hunkLocation(header: string, ordinal: number) {
  const context = /^@@[^@]*@@\s*(.*)$/m.exec(header)?.[1]?.trim()
  return context || `change segment ${ordinal}`
}

export function createSegmentedDiff(
  unifiedDiff: string,
  changedFiles: readonly string[],
): {
  readonly segments: readonly HostedSourceSegment[]
  createPatch(segmentIds: readonly string[]): Buffer
} {
  const blocks = fileBlocks(unifiedDiff)
  if (blocks.length !== changedFiles.length || blocks.length === 0) {
    throw new HostedGenerationError({
      code: 'SOURCE_UNAVAILABLE',
      message: 'The verified diff could not be divided into deterministic change segments.',
    })
  }

  const internal: InternalSegment[] = []
  let order = 0
  blocks.forEach((block, fileIndex) => {
    const path = changedFiles[fileIndex]
    const lines = block.split('\n')
    const hunkIndexes = lines
      .map((line, index) => line.startsWith('@@ ') ? index : -1)
      .filter((index) => index >= 0)
    const mustStayWhole = hunkIndexes.length <= 1 || /^(?:new file mode|deleted file mode|old mode|new mode|similarity index|rename from|rename to|GIT binary patch|Binary files )/m.test(block)

    if (mustStayWhole) {
      order += 1
      const stats = lineStats(block)
      internal.push({
        id: `segment-${String(order).padStart(4, '0')}`,
        path,
        location: hunkIndexes[0] === undefined
          ? 'whole-file change'
          : hunkLocation(lines[hunkIndexes[0]], 1),
        ...stats,
        order,
        header: '',
        body: block,
        wholeFile: true,
      })
      return
    }

    const header = `${lines
      .slice(0, hunkIndexes[0])
      .filter((line) => !line.startsWith('index '))
      .join('\n')}\n`
    hunkIndexes.forEach((hunkIndex, hunkOffset) => {
      order += 1
      const nextHunk = hunkIndexes[hunkOffset + 1] ?? lines.length - 1
      const body = `${lines.slice(hunkIndex, nextHunk).join('\n')}\n`
      const stats = lineStats(body)
      internal.push({
        id: `segment-${String(order).padStart(4, '0')}`,
        path,
        location: hunkLocation(lines[hunkIndex], hunkOffset + 1),
        ...stats,
        order,
        header,
        body,
        wholeFile: false,
      })
    })
  })

  const byId = new Map(internal.map((segment) => [segment.id, segment]))
  return {
    segments: internal.map(({id, path, location, additions, deletions}) => ({
      id,
      path,
      location,
      additions,
      deletions,
    })),
    createPatch(segmentIds) {
      if (segmentIds.length === 0 || new Set(segmentIds).size !== segmentIds.length) {
        throw new HostedGenerationError({
          code: 'PROVIDER_OUTPUT_INVALID',
          message: 'Gemini returned an empty or duplicate change-segment assignment.',
        })
      }
      const selected = segmentIds.map((id) => byId.get(id))
      if (selected.some((segment) => segment === undefined)) {
        throw new HostedGenerationError({
          code: 'PROVIDER_OUTPUT_INVALID',
          message: 'Gemini returned an unknown change segment.',
        })
      }
      const ordered = (selected as InternalSegment[]).sort((left, right) => left.order - right.order)
      const groups = new Map<string, InternalSegment[]>()
      for (const segment of ordered) {
        groups.set(segment.path, [...(groups.get(segment.path) ?? []), segment])
      }
      const patch = [...groups.values()].map((segments) => {
        if (segments.some((segment) => segment.wholeFile)) return segments.map((segment) => segment.body).join('')
        return `${segments[0].header}${segments.map((segment) => segment.body).join('')}`
      }).join('')
      return Buffer.from(patch, 'utf8')
    },
  }
}
