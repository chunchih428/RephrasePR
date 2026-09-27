import {randomUUID} from 'node:crypto'
import {mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises'
import path from 'node:path'

import type {ChangedFile, PullRequestWorkspace, ReframedCommit} from '@/domain/review-stack'
import fixtureIdentity from '../../../fixtures/repository.json'
import type {ValidatedBundle} from './contract'
import {parseNumstat, parseUnifiedDiff, statusForLevel} from './diff-parser'
import {BundleValidationError} from './errors'
import {runGit} from './git-runner'

function dataRoot() {
  return path.resolve(process.env.REVIEW_STACK_DATA_ROOT ?? '.data', 'reviewstack')
}

async function ensureFixtureCache() {
  const cacheParent = path.join(dataRoot(), 'git-cache')
  const cachePath = path.join(cacheParent, 'checkout-platform.git')
  await mkdir(cacheParent, {recursive: true})
  try {
    runGit(['rev-parse', '--is-bare-repository'], {gitDirectory: cachePath})
    return cachePath
  } catch {
    // A missing or stale cache is rebuilt below from the committed fixture bundle.
  }

  const staleCache = `${cachePath}.stale-${randomUUID()}`
  try {
    await rename(cachePath, staleCache)
    await rm(staleCache, {recursive: true, force: true})
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const temporaryCache = `${cachePath}.building-${randomUUID()}`
  try {
    runGit(['clone', '--bare', path.resolve('fixtures', 'checkout-platform.bundle'), temporaryCache], {
      cwd: process.cwd(),
      trustedLocalClone: true,
    })
    try {
      await rename(temporaryCache, cachePath)
    } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) {
        throw error
      }
    }
  } finally {
    await rm(temporaryCache, {recursive: true, force: true})
  }
  runGit(['rev-parse', '--is-bare-repository'], {gitDirectory: cachePath})
  return cachePath
}

async function ensurePublicRepositoryCache(bundle: ValidatedBundle) {
  const {owner, name} = bundle.manifest.repository
  const cacheParent = path.join(dataRoot(), 'git-cache')
  const cachePath = path.join(cacheParent, `${owner}--${name}.git`)
  await mkdir(cacheParent, {recursive: true})

  try {
    runGit(['rev-parse', '--is-bare-repository'], {gitDirectory: cachePath})
  } catch {
    const temporaryCache = `${cachePath}.building-${randomUUID()}`
    try {
      runGit(['init', '--bare', temporaryCache], {cwd: process.cwd()})
      runGit(
        ['remote', 'add', 'origin', `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}.git`],
        {gitDirectory: temporaryCache},
      )
      try {
        await rename(temporaryCache, cachePath)
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) {
          throw error
        }
      }
    } finally {
      await rm(temporaryCache, {recursive: true, force: true})
    }
  }

  const pullRequestRef = `refs/reviewstack/pr-${bundle.manifest.pullRequestNumber}-head`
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
      bundle.manifest.baseSha,
      `+refs/pull/${bundle.manifest.pullRequestNumber}/head:${pullRequestRef}`,
    ],
    {gitDirectory: cachePath},
  )
  const fetchedHead = runGit(['rev-parse', pullRequestRef], {gitDirectory: cachePath}).trim()
  if (fetchedHead !== bundle.manifest.originalHeadSha) {
    throw new BundleValidationError(
      'SHA_BINDING_MISMATCH',
      'The public pull-request ref no longer matches the uploaded Head SHA.',
      {
        expectedHeadSha: bundle.manifest.originalHeadSha,
        fetchedHeadSha: fetchedHead,
      },
    )
  }
  return cachePath
}

function ensureGitCache(bundle: ValidatedBundle) {
  if (
    bundle.manifest.repository.owner === fixtureBinding.owner &&
    bundle.manifest.repository.name === fixtureBinding.repository
  ) return ensureFixtureCache()
  return ensurePublicRepositoryCache(bundle)
}

function treeFor(cachePath: string, revision: string) {
  return runGit(['rev-parse', `${revision}^{tree}`], {gitDirectory: cachePath}).trim()
}

function diffFiles(cachePath: string, fromTree: string, toTree: string): ChangedFile[] {
  const stats = parseNumstat(
    runGit(['diff', '--no-renames', '--numstat', fromTree, toTree, '--'], {gitDirectory: cachePath}),
  )
  const unified = runGit(
    ['diff', '--no-renames', '--no-color', '--no-ext-diff', '--unified=3', fromTree, toTree, '--'],
    {gitDirectory: cachePath},
  )
  return parseUnifiedDiff(unified, stats)
}

export function changedIndexContainsUnsafeMode(rawDiff: string) {
  return rawDiff.split('\0').some((entry) => {
    if (!entry.startsWith(':')) return false
    const [, newMode] = entry.slice(1).split(/\s+/, 3)
    return newMode === '120000' || newMode === '160000'
  })
}

function assertSafeIndex(worktree: string, previousTree: string, sequence: number) {
  const changedEntries = runGit(
    ['diff', '--cached', '--no-renames', '--raw', '-z', previousTree, '--'],
    {cwd: worktree, diagnostic: {sequence}},
  )
  if (changedIndexContainsUnsafeMode(changedEntries)) {
    throw new BundleValidationError(
      'PATCH_OUTPUT_UNSAFE',
      'A patch produced a symbolic link or Git link, which is not permitted.',
      {sequence},
    )
  }
}

export interface GitValidationResult {
  workspace: PullRequestWorkspace
  finalTreeSha: string
  originalFiles: ChangedFile[]
}

export async function validateGitSequence(
  bundle: ValidatedBundle,
  stackId: string,
): Promise<GitValidationResult> {
  const cachePath = await ensureGitCache(bundle)
  const expectedHeadTree = treeFor(cachePath, bundle.manifest.originalHeadSha)
  const baseTree = treeFor(cachePath, bundle.manifest.baseSha)
  const worktreesRoot = path.join(dataRoot(), 'worktrees')
  await mkdir(worktreesRoot, {recursive: true})
  const jobRoot = await mkdtemp(path.join(worktreesRoot, 'validation-'))
  const worktree = path.join(jobRoot, 'checkout')
  const patchDirectory = path.join(jobRoot, 'patches')
  await mkdir(patchDirectory, {recursive: true})

  const commits: ReframedCommit[] = []
  let previousTree = baseTree
  try {
    runGit(['worktree', 'add', '--detach', worktree, bundle.manifest.baseSha], {
      gitDirectory: cachePath,
    })

    for (const commit of bundle.result.stack.commits) {
      const patch = bundle.members.get(commit.patchPath)!
      const patchPath = path.join(patchDirectory, `${String(commit.sequence).padStart(3, '0')}.patch`)
      await writeFile(patchPath, patch, {flag: 'wx', mode: 0o600})
      const diagnostic = {sequence: commit.sequence, member: commit.patchPath}
      runGit(['apply', '--check', '--index', '--whitespace=nowarn', '--', patchPath], {
        cwd: worktree,
        diagnostic,
      })
      runGit(['apply', '--index', '--whitespace=nowarn', '--', patchPath], {
        cwd: worktree,
        diagnostic,
      })
      assertSafeIndex(worktree, previousTree, commit.sequence)
      const currentTree = runGit(['write-tree'], {cwd: worktree, diagnostic}).trim()
      const changedFiles = diffFiles(cachePath, previousTree, currentTree)
      const files = commit.fileGuides.map((guide) => changedFiles.find((file) => file.path === guide.path))
      const guidedPaths = new Set(commit.fileGuides.map((guide) => guide.path))
      if (changedFiles.length === 0) {
        throw new BundleValidationError(
          'PATCH_SEQUENCE_INVALID',
          'A Reframed Commit must produce a non-empty tree change.',
          {sequence: commit.sequence, member: commit.patchPath},
        )
      }
      if (
        files.some((file) => file === undefined) ||
        files.length !== changedFiles.length ||
        guidedPaths.size !== changedFiles.length
      ) {
        throw new BundleValidationError(
          'PATCH_SEQUENCE_INVALID',
          'fileGuides must cover every file changed by its Rephrased Commit exactly once.',
          {sequence: commit.sequence, member: commit.patchPath},
        )
      }
      commits.push({
        id: commit.id,
        sequence: commit.sequence,
        title: commit.title,
        purpose: commit.purpose,
        orderingReason: commit.orderingReason,
        level: commit.reviewLevel,
        classificationReason: commit.classificationReason,
        risk: commit.risk,
        status: statusForLevel(commit.reviewLevel),
        crossRoundState: 'added',
        dependencies: commit.dependencies,
        reviewQuestions: commit.reviewQuestions,
        readerGuide: commit.readerGuide,
        fileGuides: commit.fileGuides,
        files: files as ChangedFile[],
        hasDirection: false,
        confidence: commit.confidence,
        treeSha: currentTree,
      })
      previousTree = currentTree
    }

    if (previousTree !== expectedHeadTree) {
      throw new BundleValidationError(
        'FINAL_TREE_MISMATCH',
        'The final patch sequence does not reproduce the Original Head tree.',
        {expectedTreeSha: expectedHeadTree, actualTreeSha: previousTree},
      )
    }

    const shortHead = bundle.manifest.originalHeadSha.slice(0, 7)
    const shortBase = bundle.manifest.baseSha.slice(0, 7)
    return {
      finalTreeSha: previousTree,
      originalFiles: diffFiles(cachePath, baseTree, expectedHeadTree),
      workspace: {
        repository: {
          owner: bundle.manifest.repository.owner,
          name: bundle.manifest.repository.name,
          visibility: 'private',
        },
        pullRequest: {
          number: bundle.manifest.pullRequestNumber,
          title: 'Extract payment authorization from checkout orchestration',
          author: 'fixture-author',
          state: 'open',
          baseBranch: 'main',
          headBranch: 'fixture/payment-provider-boundary',
        },
        activeRoundId: `round-${shortHead}`,
        rounds: [
          {
            id: `round-${shortHead}`,
            headSha: shortHead,
            baseSha: shortBase,
            label: 'Current',
            state: 'current',
            changedUnits: commits.length,
            reviewed: false,
          },
        ],
        activeStack: {
          id: stackId,
          title: bundle.result.stack.title,
          generator: `${bundle.result.generator.name} · ${bundle.result.generator.version}`,
          createdAt: new Date().toISOString(),
          verifiedTree: true,
          finalTreeSha: previousTree,
          lifecycle: 'draft',
          commits,
        },
      },
    }
  } finally {
    try {
      // A failed validation can leave staged changes. Git requires force twice
      // when a worktree is both dirty and otherwise resistant to removal.
      runGit(['worktree', 'remove', '--force', '--force', worktree], {gitDirectory: cachePath})
    } catch {
      // The worktree may not have been registered if setup failed.
    }
    await rm(jobRoot, {recursive: true, force: true, maxRetries: 3, retryDelay: 100})
    try {
      runGit(['worktree', 'prune'], {gitDirectory: cachePath})
    } catch {
      // Cleanup is best-effort; the next validation also prunes stale metadata.
    }
  }
}

export const fixtureBinding = {
  owner: 'octo-labs',
  repository: 'checkout-platform',
  pullRequestNumber: 184,
  baseSha: fixtureIdentity.baseSha,
  originalHeadSha: fixtureIdentity.headSha,
} as const
