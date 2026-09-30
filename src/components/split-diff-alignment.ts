import type {DiffLine} from '@/domain/review-stack'

export type IndexedDiffLine = {
  readonly index: number
  readonly line: DiffLine
}

export type SplitDiffRow = {
  readonly left: IndexedDiffLine | null
  readonly right: IndexedDiffLine | null
}

const gapPenalty = 0.35
const minimumPairSimilarity = 0.42
const maximumDynamicProgrammingCells = 250_000

function normalizedContent(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

function bigrams(value: string) {
  if (value.length < 2) return value ? [value] : []
  return Array.from({length: value.length - 1}, (_, index) => value.slice(index, index + 2))
}

function diceCoefficient(left: string, right: string) {
  if (left === right) return 1
  const leftPairs = bigrams(left)
  const rightPairs = bigrams(right)
  if (leftPairs.length === 0 || rightPairs.length === 0) return 0
  const rightCounts = new Map<string, number>()
  for (const pair of rightPairs) rightCounts.set(pair, (rightCounts.get(pair) ?? 0) + 1)
  let overlap = 0
  for (const pair of leftPairs) {
    const count = rightCounts.get(pair) ?? 0
    if (count === 0) continue
    overlap += 1
    rightCounts.set(pair, count - 1)
  }
  return (2 * overlap) / (leftPairs.length + rightPairs.length)
}

function tokenJaccard(left: string, right: string) {
  const tokenize = (value: string) => new Set(value.match(/[A-Za-z_][A-Za-z0-9_]*|\d+|[^\s\w]/g) ?? [])
  const leftTokens = tokenize(left)
  const rightTokens = tokenize(right)
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0
  let intersection = 0
  for (const token of leftTokens) if (rightTokens.has(token)) intersection += 1
  return intersection / (leftTokens.size + rightTokens.size - intersection)
}

export function splitLineSimilarity(left: string, right: string) {
  const normalizedLeft = normalizedContent(left)
  const normalizedRight = normalizedContent(right)
  if (normalizedLeft === normalizedRight) return 1
  return (diceCoefficient(normalizedLeft, normalizedRight) * 0.7) +
    (tokenJaccard(normalizedLeft, normalizedRight) * 0.3)
}

function greedyAlignment(
  deletions: readonly IndexedDiffLine[],
  additions: readonly IndexedDiffLine[],
) {
  const rows: SplitDiffRow[] = []
  let deletionIndex = 0
  let additionIndex = 0
  while (deletionIndex < deletions.length || additionIndex < additions.length) {
    const deletion = deletions[deletionIndex]
    const addition = additions[additionIndex]
    if (!deletion) {
      rows.push({left: null, right: addition})
      additionIndex += 1
      continue
    }
    if (!addition) {
      rows.push({left: deletion, right: null})
      deletionIndex += 1
      continue
    }
    const directSimilarity = splitLineSimilarity(deletion.line.content, addition.line.content)
    if (directSimilarity >= minimumPairSimilarity) {
      rows.push({left: deletion, right: addition})
      deletionIndex += 1
      additionIndex += 1
      continue
    }
    const nextAdditionSimilarity = additions[additionIndex + 1]
      ? splitLineSimilarity(deletion.line.content, additions[additionIndex + 1].line.content)
      : 0
    const nextDeletionSimilarity = deletions[deletionIndex + 1]
      ? splitLineSimilarity(deletions[deletionIndex + 1].line.content, addition.line.content)
      : 0
    if (nextAdditionSimilarity > nextDeletionSimilarity && nextAdditionSimilarity >= minimumPairSimilarity) {
      rows.push({left: null, right: addition})
      additionIndex += 1
    } else if (nextDeletionSimilarity >= minimumPairSimilarity) {
      rows.push({left: deletion, right: null})
      deletionIndex += 1
    } else {
      rows.push({left: deletion, right: null})
      deletionIndex += 1
    }
  }
  return rows
}

function alignChangedBlock(block: readonly IndexedDiffLine[]) {
  const deletions = block.filter((item) => item.line.kind === 'deletion')
  const additions = block.filter((item) => item.line.kind === 'addition')
  if (deletions.length === 0) return additions.map((right) => ({left: null, right}))
  if (additions.length === 0) return deletions.map((left) => ({left, right: null}))
  if (deletions.length * additions.length > maximumDynamicProgrammingCells) {
    return greedyAlignment(deletions, additions)
  }

  const scores = Array.from(
    {length: deletions.length + 1},
    () => new Float64Array(additions.length + 1),
  )
  const moves = Array.from(
    {length: deletions.length + 1},
    () => new Uint8Array(additions.length + 1),
  )
  for (let index = 1; index <= deletions.length; index += 1) {
    scores[index][0] = scores[index - 1][0] - gapPenalty
    moves[index][0] = 1
  }
  for (let index = 1; index <= additions.length; index += 1) {
    scores[0][index] = scores[0][index - 1] - gapPenalty
    moves[0][index] = 2
  }
  for (let deletionIndex = 1; deletionIndex <= deletions.length; deletionIndex += 1) {
    for (let additionIndex = 1; additionIndex <= additions.length; additionIndex += 1) {
      const similarity = splitLineSimilarity(
        deletions[deletionIndex - 1].line.content,
        additions[additionIndex - 1].line.content,
      )
      const pairScore = similarity >= minimumPairSimilarity
        ? scores[deletionIndex - 1][additionIndex - 1] + similarity
        : Number.NEGATIVE_INFINITY
      const deleteScore = scores[deletionIndex - 1][additionIndex] - gapPenalty
      const addScore = scores[deletionIndex][additionIndex - 1] - gapPenalty
      if (pairScore >= deleteScore && pairScore >= addScore) {
        scores[deletionIndex][additionIndex] = pairScore
        moves[deletionIndex][additionIndex] = 3
      } else if (deleteScore > addScore) {
        scores[deletionIndex][additionIndex] = deleteScore
        moves[deletionIndex][additionIndex] = 1
      } else {
        scores[deletionIndex][additionIndex] = addScore
        moves[deletionIndex][additionIndex] = 2
      }
    }
  }

  const reversed: SplitDiffRow[] = []
  let deletionIndex = deletions.length
  let additionIndex = additions.length
  while (deletionIndex > 0 || additionIndex > 0) {
    const move = moves[deletionIndex][additionIndex]
    if (move === 3) {
      reversed.push({left: deletions[deletionIndex - 1], right: additions[additionIndex - 1]})
      deletionIndex -= 1
      additionIndex -= 1
    } else if (move === 1) {
      reversed.push({left: deletions[deletionIndex - 1], right: null})
      deletionIndex -= 1
    } else {
      reversed.push({left: null, right: additions[additionIndex - 1]})
      additionIndex -= 1
    }
  }
  return reversed.reverse()
}

export function alignSplitDiffLines(lines: readonly DiffLine[]) {
  const rows: SplitDiffRow[] = []
  let changedBlock: IndexedDiffLine[] = []
  const flushChangedBlock = () => {
    if (changedBlock.length === 0) return
    rows.push(...alignChangedBlock(changedBlock))
    changedBlock = []
  }
  lines.forEach((line, index) => {
    const indexed = {line, index}
    if (line.kind === 'context') {
      flushChangedBlock()
      rows.push({left: indexed, right: indexed})
    } else {
      changedBlock.push(indexed)
    }
  })
  flushChangedBlock()
  return rows
}
