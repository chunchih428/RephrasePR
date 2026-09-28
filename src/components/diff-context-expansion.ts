import type {DiffLine} from '@/domain/review-stack'

export const CONTEXT_EXPANSION_STEP = 20

export type ContextExpansionDirection = 'up' | 'down'
export type ContextExpansionTarget = 'lines' | 'function'

export interface ContextReveal {
  readonly fromStart: number
  readonly fromEnd: number
}

function indentation(content: string) {
  const prefix = /^\s*/.exec(content)?.[0] ?? ''
  return [...prefix].reduce((total, character) => total + (character === '\t' ? 4 : 1), 0)
}

function looksLikeFunctionStart(content: string) {
  const line = content.trim()
  if (!line || /^(?:if|for|while|switch|catch|return|throw|new)\b/.test(line)) return false
  return /^(?:export\s+)?(?:async\s+)?function\s+[\w$]+\s*\(/.test(line)
    || /^(?:async\s+)?def\s+\w+\s*\(/.test(line)
    || /^func\s*(?:\([^)]*\)\s*)?\w+\s*\(/.test(line)
    || /^(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/.test(line)
    || /^[~\w]+::[~\w]+\s*\(/.test(line)
    || /^(?:(?:static|inline|virtual|constexpr|consteval|explicit|friend|extern)\s+)*(?:[\w:<>~*&\[\],]+\s+)+[~\w:]+\s*\(/.test(line)
}

function findFunctionStart(
  lines: readonly DiffLine[],
  hiddenStart: number,
  hiddenEnd: number,
) {
  for (let index = hiddenEnd - 1; index >= hiddenStart; index -= 1) {
    if (looksLikeFunctionStart(lines[index]?.content ?? '')) return index
  }
  return hiddenStart
}

function findFunctionEnd(
  lines: readonly DiffLine[],
  hiddenStart: number,
  hiddenEnd: number,
  beforeContent: string,
) {
  const anchorIndent = indentation(beforeContent)
  const closingBraces: Array<{index: number; indent: number}> = []
  for (let index = hiddenStart; index < hiddenEnd; index += 1) {
    const content = lines[index]?.content ?? ''
    const trimmed = content.trim()
    if (!trimmed) continue

    if (/^}[),;\s]*$/.test(trimmed)) closingBraces.push({index, indent: indentation(content)})
  }

  if (closingBraces.length > 0) {
    // Prefer the least-indented closing brace so nested blocks do not masquerade
    // as the function tail. Include that brace in the revealed context.
    const functionIndent = Math.min(...closingBraces.map((candidate) => candidate.indent))
    if (functionIndent < Math.max(anchorIndent, 1)) {
      return closingBraces.find((candidate) => candidate.indent === functionIndent)?.index
        ?? hiddenEnd - 1
    }
  }

  // Python-like languages: the first least-indented statement is outside the function.
  if (anchorIndent > 0) {
    const candidates = lines.slice(hiddenStart, hiddenEnd)
      .map((line, offset) => ({
        index: hiddenStart + offset,
        content: line.content.trim(),
        indent: indentation(line.content),
      }))
      .filter((line) => line.content && line.indent < anchorIndent)
    if (candidates.length > 0) {
      const outerIndent = Math.min(...candidates.map((candidate) => candidate.indent))
      const boundary = candidates.find((candidate) => candidate.indent === outerIndent)
      if (boundary) return Math.max(hiddenStart, boundary.index - 1)
    }
  }
  return hiddenEnd - 1
}

export function revealDiffContext(
  lines: readonly DiffLine[],
  current: ContextReveal,
  direction: ContextExpansionDirection,
  target: ContextExpansionTarget,
  anchors: {readonly beforeContent: string},
): ContextReveal {
  const fromStart = Math.max(0, Math.min(lines.length, current.fromStart))
  const fromEnd = Math.max(0, Math.min(lines.length - fromStart, current.fromEnd))
  const hiddenStart = fromStart
  const hiddenEnd = lines.length - fromEnd
  if (hiddenStart >= hiddenEnd) return {fromStart, fromEnd}

  if (direction === 'up') {
    const revealStart = target === 'lines'
      ? Math.max(hiddenStart, hiddenEnd - CONTEXT_EXPANSION_STEP)
      : findFunctionStart(lines, hiddenStart, hiddenEnd)
    return {fromStart, fromEnd: lines.length - revealStart}
  }

  const revealEnd = target === 'lines'
    ? Math.min(hiddenEnd, hiddenStart + CONTEXT_EXPANSION_STEP)
    : findFunctionEnd(lines, hiddenStart, hiddenEnd, anchors.beforeContent) + 1
  return {fromStart: revealEnd, fromEnd}
}

export function remainingHiddenContext(lineCount: number, reveal: ContextReveal) {
  return Math.max(0, lineCount - reveal.fromStart - reveal.fromEnd)
}
