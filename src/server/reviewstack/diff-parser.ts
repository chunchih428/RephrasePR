import type {ChangedFile, DiffLine, ReframedCommit} from '@/domain/review-stack'

function parseCount(value: string) {
  return value === '-' ? 0 : Number.parseInt(value, 10) || 0
}

export function parseNumstat(output: string) {
  const stats = new Map<string, {additions: number; deletions: number}>()
  for (const line of output.split('\n')) {
    if (!line) continue
    const [added = '0', deleted = '0', ...pathParts] = line.split('\t')
    const filePath = pathParts.join('\t')
    if (filePath) stats.set(filePath, {additions: parseCount(added), deletions: parseCount(deleted)})
  }
  return stats
}

export function parseUnifiedDiff(
  output: string,
  stats: ReadonlyMap<string, {additions: number; deletions: number}>,
): ChangedFile[] {
  const files = new Map<string, ChangedFile>()
  let current: ChangedFile | null = null
  let oldLine = 0
  let newLine = 0
  let inHunk = false

  for (const line of output.split('\n')) {
    if (line.startsWith('diff --git ')) {
      current = null
      inHunk = false
      continue
    }
    if (line.startsWith('+++ b/')) {
      const filePath = line.slice(6)
      const fileStats = stats.get(filePath) ?? {additions: 0, deletions: 0}
      current = {path: filePath, ...fileStats, lines: []}
      files.set(filePath, current)
      continue
    }
    if (line === '+++ /dev/null' && current) continue
    if (line.startsWith('@@ ') && current) {
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
      if (match) {
        oldLine = Number.parseInt(match[1], 10)
        newLine = Number.parseInt(match[2], 10)
        inHunk = true
      }
      continue
    }
    if (!current || !inHunk || line.startsWith('\\ No newline')) continue

    let parsed: DiffLine | null = null
    if (line.startsWith('+')) {
      parsed = {oldLine: null, newLine, kind: 'addition', content: line.slice(1)}
      newLine += 1
    } else if (line.startsWith('-')) {
      parsed = {oldLine, newLine: null, kind: 'deletion', content: line.slice(1)}
      oldLine += 1
    } else if (line.startsWith(' ')) {
      parsed = {oldLine, newLine, kind: 'context', content: line.slice(1)}
      oldLine += 1
      newLine += 1
    }
    if (parsed) current.lines.push(parsed)
  }

  for (const [filePath, fileStats] of stats) {
    if (!files.has(filePath)) files.set(filePath, {path: filePath, ...fileStats, lines: []})
  }
  return [...files.values()]
}

export function statusForLevel(level: ReframedCommit['level']): ReframedCommit['status'] {
  return level === 'low' ? 'needs-agent-check' : 'needs-senior-review'
}
