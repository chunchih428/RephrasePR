export type ReviewCommentSide = 'left' | 'right'

export type FileReviewCommentInput = {
  readonly scope: 'file'
  readonly body: string
  readonly filePath: string
}

export type LineReviewCommentInput = {
  readonly scope: 'line'
  readonly body: string
  readonly filePath: string
  readonly lineIndex: number
  readonly lineKey: string
  readonly lineLabel: string
  readonly side: ReviewCommentSide
  readonly oldLine: number | null
  readonly newLine: number | null
  readonly lineKind: 'addition' | 'deletion' | 'context'
}

export type ReviewCommentInput = FileReviewCommentInput | LineReviewCommentInput

export type SubmittedReviewComment = ReviewCommentInput & {
  readonly id: string
  readonly submittedAt: string
}

export type ReviewSubmissionDecision = 'comment' | 'approve'

export type ReviewSubmissionInput = {
  readonly reframedCommitId: string
  readonly expectedVersion: number
  readonly idempotencyKey: string
  readonly decision: ReviewSubmissionDecision
  readonly overallComment: string
  readonly comments: readonly ReviewCommentInput[]
}

const safeTextPattern = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const lineKeyPattern = /^\d+:\d*:\d*:(?:addition|deletion|context)$/
const lineLabelPattern = /^[LR]\d+$/

function invalid(message: string): never {
  throw new Error(message)
}

function normalizeText(value: unknown, label: string, maximumLength: number) {
  if (typeof value !== 'string') invalid(`${label} must be text.`)
  const normalized = value.trim()
  if (!normalized || normalized.length > maximumLength || safeTextPattern.test(normalized)) {
    invalid(`${label} must contain 1 to ${maximumLength} safe text characters.`)
  }
  return normalized
}

function normalizeFilePath(value: unknown) {
  if (typeof value !== 'string') invalid('A comment file path is required.')
  const normalized = value.trim()
  if (
    !normalized ||
    normalized.length > 4_096 ||
    safeTextPattern.test(normalized) ||
    normalized.startsWith('/') ||
    normalized.includes('\\') ||
    normalized.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    invalid('A comment file path is invalid.')
  }
  return normalized
}

function normalizeNullableLine(value: unknown, label: string) {
  if (value === null) return null
  if (!Number.isSafeInteger(value) || Number(value) < 1) invalid(`${label} is invalid.`)
  return Number(value)
}

export function normalizeReviewComments(value: unknown): ReviewCommentInput[] {
  if (!Array.isArray(value) || value.length > 100) {
    invalid('A review may contain at most 100 inline or file comments.')
  }
  return value.map((candidate, index) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      invalid(`Review comment ${index + 1} is invalid.`)
    }
    const comment = candidate as Record<string, unknown>
    const body = normalizeText(comment.body, `Review comment ${index + 1}`, 10_000)
    const filePath = normalizeFilePath(comment.filePath)
    if (comment.scope === 'file') return {scope: 'file', body, filePath}
    if (comment.scope !== 'line') invalid(`Review comment ${index + 1} has an invalid scope.`)
    if (!Number.isSafeInteger(comment.lineIndex) || Number(comment.lineIndex) < 0) {
      invalid(`Review comment ${index + 1} has an invalid line index.`)
    }
    if (typeof comment.lineKey !== 'string' || !lineKeyPattern.test(comment.lineKey)) {
      invalid(`Review comment ${index + 1} has an invalid line anchor.`)
    }
    if (typeof comment.lineLabel !== 'string' || !lineLabelPattern.test(comment.lineLabel)) {
      invalid(`Review comment ${index + 1} has an invalid line label.`)
    }
    if (comment.side !== 'left' && comment.side !== 'right') {
      invalid(`Review comment ${index + 1} has an invalid diff side.`)
    }
    if (!['addition', 'deletion', 'context'].includes(String(comment.lineKind))) {
      invalid(`Review comment ${index + 1} has an invalid line kind.`)
    }
    const oldLine = normalizeNullableLine(comment.oldLine, 'The old line number')
    const newLine = normalizeNullableLine(comment.newLine, 'The new line number')
    if (oldLine === null && newLine === null) invalid(`Review comment ${index + 1} has no line number.`)
    return {
      scope: 'line',
      body,
      filePath,
      lineIndex: Number(comment.lineIndex),
      lineKey: comment.lineKey,
      lineLabel: comment.lineLabel,
      side: comment.side,
      oldLine,
      newLine,
      lineKind: comment.lineKind as LineReviewCommentInput['lineKind'],
    }
  })
}

export function normalizeOverallComment(value: unknown) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string') invalid('The overall comment must be text.')
  const normalized = value.trim()
  if (normalized.length > 20_000 || safeTextPattern.test(normalized)) {
    invalid('The overall comment must contain at most 20000 safe text characters.')
  }
  return normalized
}

export function validateReviewCommentTargets(
  comments: readonly ReviewCommentInput[],
  files: readonly {
    readonly path: string
    readonly lines: readonly {
      readonly oldLine: number | null
      readonly newLine: number | null
      readonly kind: 'addition' | 'deletion' | 'context'
    }[]
  }[],
) {
  for (const comment of comments) {
    const file = files.find((candidate) => candidate.path === comment.filePath)
    if (!file) invalid('A review comment refers to a file outside this Rephrased Commit.')
    if (comment.scope === 'file') continue
    const line = file.lines[comment.lineIndex]
    const expectedKey = line
      ? `${comment.lineIndex}:${line.oldLine ?? ''}:${line.newLine ?? ''}:${line.kind}`
      : ''
    const expectedSide = line?.newLine !== null ? 'right' : 'left'
    const expectedLabel = line
      ? `${line.newLine !== null ? 'R' : 'L'}${line.newLine ?? line.oldLine ?? comment.lineIndex + 1}`
      : ''
    if (
      !line ||
      comment.lineKey !== expectedKey ||
      comment.lineLabel !== expectedLabel ||
      comment.side !== expectedSide ||
      comment.oldLine !== line.oldLine ||
      comment.newLine !== line.newLine ||
      comment.lineKind !== line.kind
    ) {
      invalid('A review comment line anchor no longer matches this immutable Rephrased Commit.')
    }
  }
}
