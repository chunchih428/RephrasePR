import type {ChangedFile, DiffLine} from './review-stack'

interface HunkHeader {
  oldStart: number
  oldLength: number
  newStart: number
  newLength: number
}

const HUNK_HEADER_REGEX = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const DIFF_GIT_HEADER_REGEX = /^diff --git a\/(.+?) b\/(.+)$/

export function parseHunkHeader(headerLine: string): HunkHeader | null {
  const match = headerLine.match(HUNK_HEADER_REGEX)
  if (!match) return null

  const oldStart = Number.parseInt(match[1], 10)
  const oldLength = match[2] !== undefined ? Number.parseInt(match[2], 10) : 1
  const newStart = Number.parseInt(match[3], 10)
  const newLength = match[4] !== undefined ? Number.parseInt(match[4], 10) : 1

  return {oldStart, oldLength, newStart, newLength}
}

function cleanFilePath(rawPath: string): string {
  if (rawPath.startsWith('a/') || rawPath.startsWith('b/')) {
    return rawPath.slice(2)
  }
  return rawPath
}

export function parseUnifiedDiff(rawDiff: string): ChangedFile[] {
  if (!rawDiff || rawDiff.trim().length === 0) {
    return []
  }

  const lines = rawDiff.split(/\r?\n/)
  const files: ChangedFile[] = []

  let currentFile: ChangedFile | null = null
  let currentOldLine = 0
  let currentNewLine = 0
  let inHunk = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Check for git diff header
    const gitMatch = line.match(DIFF_GIT_HEADER_REGEX)
    if (gitMatch) {
      if (currentFile) {
        files.push(currentFile)
      }
      currentFile = {
        path: gitMatch[2],
        additions: 0,
        deletions: 0,
        lines: [],
      }
      inHunk = false
      continue
    }

    // Check for --- or +++ file path declarations
    if (line.startsWith('--- ')) {
      const pathPart = line.slice(4).trim()
      if (pathPart !== '/dev/null' && !currentFile) {
        currentFile = {
          path: cleanFilePath(pathPart),
          additions: 0,
          deletions: 0,
          lines: [],
        }
      }
      continue
    }

    if (line.startsWith('+++ ')) {
      const pathPart = line.slice(4).trim()
      if (pathPart !== '/dev/null') {
        const cleaned = cleanFilePath(pathPart)
        if (currentFile) {
          currentFile.path = cleaned
        } else {
          currentFile = {
            path: cleaned,
            additions: 0,
            deletions: 0,
            lines: [],
          }
        }
      }
      continue
    }

    // Check for hunk header
    if (line.startsWith('@@ ')) {
      const header = parseHunkHeader(line)
      if (header) {
        if (!currentFile) {
          currentFile = {
            path: 'unknown',
            additions: 0,
            deletions: 0,
            lines: [],
          }
        }
        currentOldLine = header.oldStart
        currentNewLine = header.newStart
        inHunk = true
      }
      continue
    }

    if (!inHunk || !currentFile) {
      continue
    }

    // Process diff content lines
    if (line.startsWith('+')) {
      const diffLine: DiffLine = {
        oldLine: null,
        newLine: currentNewLine,
        kind: 'addition',
        content: line.slice(1),
      }
      currentFile.lines.push(diffLine)
      currentFile.additions += 1
      currentNewLine += 1
    } else if (line.startsWith('-')) {
      const diffLine: DiffLine = {
        oldLine: currentOldLine,
        newLine: null,
        kind: 'deletion',
        content: line.slice(1),
      }
      currentFile.lines.push(diffLine)
      currentFile.deletions += 1
      currentOldLine += 1
    } else if (line.startsWith(' ')) {
      const diffLine: DiffLine = {
        oldLine: currentOldLine,
        newLine: currentNewLine,
        kind: 'context',
        content: line.slice(1),
      }
      currentFile.lines.push(diffLine)
      currentOldLine += 1
      currentNewLine += 1
    } else if (line.startsWith('\\ No newline at end of file')) {
      // Metainfo line, ignore for line counts
      continue
    } else if (line === '') {
      // Empty line within a hunk is often treated as empty context line
      const diffLine: DiffLine = {
        oldLine: currentOldLine,
        newLine: currentNewLine,
        kind: 'context',
        content: '',
      }
      currentFile.lines.push(diffLine)
      currentOldLine += 1
      currentNewLine += 1
    }
  }

  if (currentFile) {
    files.push(currentFile)
  }

  return files
}

export function summarizeDiffStats(files: ChangedFile[]): {
  totalAdditions: number
  totalDeletions: number
  totalFiles: number
} {
  let totalAdditions = 0
  let totalDeletions = 0

  for (const file of files) {
    totalAdditions += file.additions
    totalDeletions += file.deletions
  }

  return {
    totalAdditions,
    totalDeletions,
    totalFiles: files.length,
  }
}
