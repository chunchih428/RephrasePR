'use server'

import {readVerifiedDiffContext} from './context-expansion'

export async function expandVerifiedDiffContext(stackRevisionId: string, input: {
  readonly reframedCommitId: string
  readonly filePath: string
  readonly gapAfterLineIndex: number
}) {
  const tier = process.env.REVIEW_STACK_DEPLOYMENT_TIER ?? 'local'
  if (process.env.NODE_ENV === 'production' || tier !== 'local') {
    throw new Error('Diff context expansion is unavailable without an authenticated source session.')
  }
  if (!/^[a-f0-9]{32}$/.test(stackRevisionId)) throw new Error('Invalid Stack Revision identifier.')
  return readVerifiedDiffContext(stackRevisionId, input)
}
