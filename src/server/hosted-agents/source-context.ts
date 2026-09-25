import {mkdir, rename, rm} from 'node:fs/promises'
import path from 'node:path'
import {randomUUID} from 'node:crypto'

import {runGit} from '@/server/reviewstack/git-runner'
import type {AgentTaskEnvelope} from '@/server/agent-tasks/types'
import {HostedGenerationError} from './errors'

export interface HostedSourceContext {
  readonly changedFiles: readonly string[]
  readonly unifiedDiff: string
  createPatch(files: readonly string[]): Buffer
}

async function ensureCache(task: AgentTaskEnvelope) {
  const {owner, name} = task.repository
  const parent = path.resolve(
    process.env.REVIEW_STACK_DATA_ROOT ?? '.data',
    'reviewstack',
    'git-cache',
  )
  const cache = path.join(parent, `${owner}--${name}.git`)
  await mkdir(parent, {recursive: true})
  try {
    runGit(['rev-parse', '--is-bare-repository'], {gitDirectory: cache})
  } catch {
    const temporary = `${cache}.building-${randomUUID()}`
    try {
      runGit(['init', '--bare', temporary], {cwd: process.cwd()})
      runGit(
        ['remote', 'add', 'origin', `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}.git`],
        {gitDirectory: temporary},
      )
      try {
        await rename(temporary, cache)
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) {
          throw error
        }
      }
    } finally {
      await rm(temporary, {recursive: true, force: true})
    }
  }

  const pullRequestRef = `refs/reviewstack/pr-${task.pullRequestNumber}-head`
  runGit(
    [
      '-c',
      'protocol.version=2',
      'fetch',
      '--force',
      '--no-tags',
      '--filter=blob:none',
      '--depth=1',
      'origin',
      task.baseSha,
      `+refs/pull/${task.pullRequestNumber}/head:${pullRequestRef}`,
    ],
    {gitDirectory: cache},
  )
  const fetchedHead = runGit(['rev-parse', pullRequestRef], {gitDirectory: cache}).trim()
  if (fetchedHead !== task.originalHeadSha) {
    throw new HostedGenerationError({
      code: 'SOURCE_UNAVAILABLE',
      message: 'The public pull-request ref no longer matches this Review Round Head SHA.',
    })
  }
  return cache
}

export async function loadHostedSourceContext(
  task: AgentTaskEnvelope,
  maxDiffBytes: number,
): Promise<HostedSourceContext> {
  let cache: string
  try {
    cache = await ensureCache(task)
  } catch (error) {
    if (error instanceof HostedGenerationError) throw error
    throw new HostedGenerationError({
      code: 'SOURCE_UNAVAILABLE',
      message: 'The exact public Base and Head Git objects could not be loaded.',
    })
  }

  const nulNames = runGit(
    ['diff', '--no-renames', '--name-only', '-z', task.baseSha, task.originalHeadSha, '--'],
    {gitDirectory: cache},
  )
  const changedFiles = nulNames.split('\0').filter(Boolean)
  if (changedFiles.length === 0) {
    throw new HostedGenerationError({
      code: 'SOURCE_UNAVAILABLE',
      message: 'The selected Review Round does not contain a non-empty Base-to-Head diff.',
    })
  }
  const unifiedDiff = runGit(
    ['diff', '--binary', '--no-renames', '--no-color', '--no-ext-diff', '--unified=3', task.baseSha, task.originalHeadSha, '--'],
    {gitDirectory: cache},
  )
  if (Buffer.byteLength(unifiedDiff, 'utf8') > maxDiffBytes) {
    throw new HostedGenerationError({
      code: 'SOURCE_TOO_LARGE',
      message: 'This PR diff exceeds the configured hosted-agent input limit. Use the local-agent workflow.',
    })
  }

  return {
    changedFiles,
    unifiedDiff,
    createPatch(files) {
      if (files.length === 0) {
        throw new HostedGenerationError({
          code: 'PROVIDER_OUTPUT_INVALID',
          message: 'Gemini returned a Rephrased Commit without changed files.',
        })
      }
      return Buffer.from(runGit(
        ['diff', '--binary', '--no-renames', '--no-color', '--no-ext-diff', task.baseSha, task.originalHeadSha, '--', ...files],
        {gitDirectory: cache},
      ), 'utf8')
    },
  }
}
