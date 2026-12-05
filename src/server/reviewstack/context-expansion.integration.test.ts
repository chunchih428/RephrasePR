import {execFileSync} from 'node:child_process'
import {mkdtemp, mkdir, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

const store = vi.hoisted(() => ({attempt: vi.fn(), workspace: vi.fn()}))
vi.mock('./attempt-store', () => ({readValidationAttempt: store.attempt, readVerifiedWorkspace: store.workspace}))
import {readVerifiedDiffContext} from './context-expansion'

let root: string
let tree: string
let largeTree: string
const input = {reframedCommitId: 'unit', filePath: 'file.ts', gapAfterLineIndex: 0}
function workspace(treeSha = tree, gap = 2) {
  return {activeStack: {commits: [{id: 'unit', treeSha, files: [{path: 'file.ts', lines: [
    {oldLine: 1, newLine: 1, kind: 'context', content: 'one'},
    {oldLine: gap + 2, newLine: gap + 2, kind: 'context', content: 'after'},
  ]}]}]}}
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'review-stack-context-git-'))
  const gitDirectory = path.join(root, 'reviewstack', 'git-cache', 'checkout-platform.git')
  await mkdir(path.dirname(gitDirectory), {recursive: true})
  execFileSync('git', ['init', '--bare', '--quiet', gitDirectory], {windowsHide: true})
  function writeTree(source: string) {
    const blob = execFileSync('git', [`--git-dir=${gitDirectory}`, 'hash-object', '-w', '--stdin'],
      {input: source, encoding: 'utf8', windowsHide: true}).trim()
    return execFileSync('git', [`--git-dir=${gitDirectory}`, 'mktree'],
      {input: `100644 blob ${blob}\tfile.ts\n`, encoding: 'utf8', windowsHide: true}).trim()
  }
  tree = writeTree('one\ntwo\nthree\nfour\n')
  largeTree = writeTree('x'.repeat(2 * 1024 * 1024 + 1))
})
beforeEach(() => {
  vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
  store.attempt.mockResolvedValue({target: {repository: 'octo-labs/checkout-platform'}})
  store.workspace.mockResolvedValue(workspace())
})
afterEach(() => vi.unstubAllEnvs())
afterAll(async () => {if (root) await rm(root, {recursive: true, force: true})})

describe('verified context from real Git objects', () => {
  it('returns only the bounded unchanged lines from the verified tree', async () => {
    expect(await readVerifiedDiffContext('fixture-attempt', input)).toEqual({lines: [
      {oldLine: 2, newLine: 2, kind: 'context', content: 'two'},
      {oldLine: 3, newLine: 3, kind: 'context', content: 'three'},
    ]})
  })
  it('rejects unpublished, missing-file, and malformed-tree targets', async () => {
    store.workspace.mockResolvedValueOnce(null)
    await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('unavailable')
    await expect(readVerifiedDiffContext('id', {...input, filePath: '../outside'})).rejects.toThrow('unavailable')
    store.workspace.mockResolvedValueOnce(workspace('not-a-sha'))
    await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('unavailable')
  })
  it('rejects invalid or excessive gaps and oversized Git objects', async () => {
    await expect(readVerifiedDiffContext('id', {...input, gapAfterLineIndex: -1})).rejects.toThrow('boundary')
    store.workspace.mockResolvedValueOnce(workspace(tree, 2001))
    await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('too large')
    store.workspace.mockResolvedValueOnce(workspace(largeTree))
    await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('too large')
    store.workspace.mockResolvedValueOnce(workspace(tree, 10))
    await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('does not contain')
  })
  it.each(['../escape', 'owner/../escape', 'owner/repo/extra', '/repo', 'owner/..'])(
    'rejects an invalid repository binding before reading Git: %s', async (repository) => {
      store.attempt.mockResolvedValue({target: {repository}})
      await expect(readVerifiedDiffContext('id', input)).rejects.toThrow('binding is invalid')
    },
  )
})
