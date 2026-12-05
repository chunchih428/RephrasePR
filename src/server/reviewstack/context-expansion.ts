import path from 'node:path'

import type {DiffLine} from '@/domain/review-stack'
import {readValidationAttempt, readVerifiedWorkspace} from './attempt-store'
import {runGit} from './git-runner'

const MAX_EXPANDABLE_FILE_BYTES = 2 * 1024 * 1024
const MAX_EXPANDABLE_GAP_LINES = 2_000

export interface OmittedContextRange {
  readonly oldStart: number
  readonly newStart: number
  readonly lineCount: number
}

export function findOmittedContextRange(
  lines: readonly DiffLine[],
  gapAfterLineIndex: number,
): OmittedContextRange | null {
  if (!Number.isSafeInteger(gapAfterLineIndex) || gapAfterLineIndex < 0) return null
  const before = lines[gapAfterLineIndex]
  const after = lines[gapAfterLineIndex + 1]
  if (
    !before ||
    !after ||
    before.oldLine === null ||
    before.newLine === null ||
    after.oldLine === null ||
    after.newLine === null
  ) return null
  const oldLineCount = after.oldLine - before.oldLine - 1
  const newLineCount = after.newLine - before.newLine - 1
  if (oldLineCount <= 0 || oldLineCount !== newLineCount) return null
  return {
    oldStart: before.oldLine + 1,
    newStart: before.newLine + 1,
    lineCount: oldLineCount,
  }
}

function cachePath(owner: string, repository: string) {
  const name = owner === 'octo-labs' && repository === 'checkout-platform'
    ? 'checkout-platform.git'
    : `${owner}--${repository}.git`
  return path.resolve(
    process.env.REVIEW_STACK_DATA_ROOT ?? '.data',
    'reviewstack',
    'git-cache',
    name,
  )
}

export async function readVerifiedDiffContext(stackRevisionId: string, input: {
  readonly reframedCommitId: string
  readonly filePath: string
  readonly gapAfterLineIndex: number
}) {
  const [attempt, workspace] = await Promise.all([
    readValidationAttempt(stackRevisionId),
    readVerifiedWorkspace(stackRevisionId),
  ])
  if (!attempt?.target || !workspace) throw new Error('The verified Review Stack is unavailable.')
  const commit = workspace.activeStack.commits.find((item) => item.id === input.reframedCommitId)
  const file = commit?.files.find((item) => item.path === input.filePath)
  if (!commit?.treeSha || !/^[a-f0-9]{40}$/.test(commit.treeSha) || !file) {
    throw new Error('The requested Rephrased Commit file is unavailable.')
  }
  const range = findOmittedContextRange(file.lines, input.gapAfterLineIndex)
  if (!range) throw new Error('The requested diff context boundary is invalid.')
  if (range.lineCount > MAX_EXPANDABLE_GAP_LINES) {
    throw new Error('This omitted context is too large to expand safely in one request.')
  }
  const [owner, repository, extra] = attempt.target.repository.split('/')
  if (!owner || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner) ||
    !repository || !/^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/.test(repository) || extra) {
    throw new Error('The Review Stack repository binding is invalid.')
  }
  const gitDirectory = cachePath(owner, repository)
  const objectName = `${commit.treeSha}:${file.path}`
  const byteLength = Number.parseInt(runGit(['cat-file', '-s', objectName], {gitDirectory}).trim(), 10)
  if (!Number.isSafeInteger(byteLength) || byteLength < 0 || byteLength > MAX_EXPANDABLE_FILE_BYTES) {
    throw new Error('This file is too large to expand safely in the browser.')
  }
  const sourceLines = runGit(['cat-file', 'blob', objectName], {gitDirectory}).split(/\r?\n/)
  const lines = Array.from({length: range.lineCount}, (_, offset): DiffLine => {
    const newLine = range.newStart + offset
    const content = sourceLines[newLine - 1]
    if (content === undefined) throw new Error('The verified Git tree does not contain the requested context lines.')
    return {
      oldLine: range.oldStart + offset,
      newLine,
      kind: 'context',
      content,
    }
  })
  return {lines}
}
