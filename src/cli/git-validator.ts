import {execFile} from 'node:child_process'
import {mkdtemp, mkdir, rm, stat, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {promisify} from 'node:util'

import type {ValidatedBundle} from '@/server/reviewstack/contract'

import type {ExactTreeValidator} from './contracts'
import {CliError} from './errors'

const execFileAsync = promisify(execFile)
const MAX_GIT_OUTPUT_BYTES = 1024 * 1024

function gitEnvironment(indexPath?: string): NodeJS.ProcessEnv {
  return {
    NODE_ENV: process.env.NODE_ENV,
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_LFS_SKIP_SMUDGE: '1',
    ...(indexPath ? {GIT_INDEX_FILE: indexPath} : {}),
  }
}

async function runGit(args: readonly string[], options?: {cwd?: string; indexPath?: string}) {
  try {
    const result = await execFileAsync('git', [...args], {
      cwd: options?.cwd,
      env: gitEnvironment(options?.indexPath),
      encoding: 'utf8',
      maxBuffer: MAX_GIT_OUTPUT_BYTES,
      windowsHide: true,
      timeout: 30_000,
    })
    return result.stdout.trim()
  } catch {
    throw new CliError(
      'BUNDLE_INVALID',
      'Local Git validation failed without modifying the source repository.',
    )
  }
}

export class LocalGitExactTreeValidator implements ExactTreeValidator {
  readonly #repositoryPath: string

  constructor(repositoryPath: string) {
    this.#repositoryPath = path.resolve(repositoryPath)
  }

  async validate(bundle: ValidatedBundle) {
    let metadata
    try {
      metadata = await stat(this.#repositoryPath)
    } catch {
      throw new CliError('IO_ERROR', 'The local repository path is unavailable.')
    }
    if (!metadata.isDirectory()) {
      throw new CliError('IO_ERROR', 'The local repository path must be a directory.')
    }

    const root = await mkdtemp(path.join(tmpdir(), 'review-stack-cli-git-'))
    const clonePath = path.join(root, 'objects.git')
    const patchPath = path.join(root, 'patches')
    const indexPath = path.join(root, 'index')
    try {
      await mkdir(patchPath, {mode: 0o700})
      await runGit([
        '-c',
        'protocol.file.allow=always',
        'clone',
        '--bare',
        '--no-local',
        '--quiet',
        '--',
        this.#repositoryPath,
        clonePath,
      ])
      await runGit(['cat-file', '-e', `${bundle.manifest.baseSha}^{commit}`], {cwd: clonePath})
      await runGit(['cat-file', '-e', `${bundle.manifest.originalHeadSha}^{commit}`], {cwd: clonePath})
      await runGit(['read-tree', bundle.manifest.baseSha], {cwd: clonePath, indexPath})

      for (const commit of bundle.result.stack.commits) {
        const member = bundle.members.get(commit.patchPath)
        if (!member) throw new CliError('BUNDLE_INVALID', 'A declared patch is unavailable.')
        const localPatch = path.join(patchPath, `${String(commit.sequence).padStart(3, '0')}.patch`)
        await writeFile(localPatch, member, {flag: 'wx', mode: 0o600})
        await runGit(
          ['apply', '--check', '--cached', '--whitespace=nowarn', '--', localPatch],
          {cwd: clonePath, indexPath},
        )
        await runGit(['apply', '--cached', '--whitespace=nowarn', '--', localPatch], {
          cwd: clonePath,
          indexPath,
        })
      }

      const unsafeEntry = (await runGit(['ls-files', '--stage'], {cwd: clonePath, indexPath}))
        .split('\n')
        .find((line) => line.startsWith('120000 ') || line.startsWith('160000 '))
      if (unsafeEntry) {
        throw new CliError('BUNDLE_INVALID', 'A patch produced a symbolic link or Git link.')
      }

      const finalTreeSha = await runGit(['write-tree'], {cwd: clonePath, indexPath})
      const expectedTreeSha = await runGit(
        ['rev-parse', `${bundle.manifest.originalHeadSha}^{tree}`],
        {cwd: clonePath},
      )
      if (finalTreeSha !== expectedTreeSha) {
        throw new CliError('BUNDLE_INVALID', 'The patch sequence does not reproduce Original Head.')
      }
      return {finalTreeSha}
    } finally {
      await rm(root, {recursive: true, force: true})
    }
  }
}
