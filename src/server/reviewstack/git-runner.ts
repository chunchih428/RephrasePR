import {spawnSync} from 'node:child_process'
import {mkdirSync, writeFileSync} from 'node:fs'
import path from 'node:path'

import {BundleValidationError} from './errors'

interface GitOptions {
  cwd?: string
  gitDirectory?: string
  diagnostic?: {sequence?: number; member?: string}
  trustedLocalClone?: boolean
}

function gitEnvironment(globalConfig: string) {
  const allowed = new Set([
    'COMSPEC',
    'LANG',
    'LC_ALL',
    'PATH',
    'PATHEXT',
    'SYSTEMROOT',
    'TEMP',
    'TMP',
    'TMPDIR',
    'WINDIR',
  ])
  const environment: NodeJS.ProcessEnv = {NODE_ENV: process.env.NODE_ENV ?? 'development'}
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.has(key.toUpperCase())) environment[key] = value
  }
  return {
    ...environment,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: globalConfig,
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_PAGER: 'cat',
  }
}

export function runGit(args: string[], options: GitOptions = {}) {
  const isolationRoot = path.resolve(
    process.env.REVIEW_STACK_DATA_ROOT ?? '.data',
    'reviewstack',
    'git-isolation',
  )
  const hooksDirectory = path.join(isolationRoot, 'disabled-hooks')
  const globalConfig = path.join(isolationRoot, 'empty-global-config')
  mkdirSync(hooksDirectory, {recursive: true})
  writeFileSync(globalConfig, '', {flag: 'a'})

  const scopedArgs = [
    ...(options.gitDirectory ? [`--git-dir=${options.gitDirectory}`] : []),
    '-c',
    `core.hooksPath=${hooksDirectory}`,
    '-c',
    'core.fsmonitor=false',
    '-c',
    `protocol.file.allow=${options.trustedLocalClone ? 'always' : 'never'}`,
    '-c',
    'commit.gpgSign=false',
    ...args,
  ]
  const result = spawnSync('git', scopedArgs, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: 10_000,
    maxBuffer: 12 * 1024 * 1024,
    windowsHide: true,
    shell: false,
    env: gitEnvironment(globalConfig),
  })

  if (result.status !== 0) {
    throw new BundleValidationError(
      'PATCH_APPLICATION_FAILED',
      'Git could not apply the declared patch sequence.',
      options.diagnostic,
    )
  }
  return result.stdout
}
