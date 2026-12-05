import {createRequire} from 'node:module'
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterAll, beforeAll, describe, expect, it} from 'vitest'
import {Linter} from 'eslint'
import nextPlugin from '@next/eslint-plugin-next'

const load = createRequire(import.meta.url)
const {getRootDirs} = load('@next/eslint-plugin-next/dist/utils/get-root-dirs') as {
  getRootDirs(context: {cwd: string; settings: {next?: {rootDir?: unknown}}}): string[]
}
const loadPrismaDependency = createRequire(load.resolve('@prisma/config'))
const {deepmerge} = loadPrismaDependency('deepmerge-ts') as {
  deepmerge(...values: unknown[]): unknown
}
let fixtureRoot: string

beforeAll(async () => {
  fixtureRoot = await mkdtemp(path.join(tmpdir(), 'review-stack-lint-compat-'))
  await mkdir(path.join(fixtureRoot, 'apps', 'web'), {recursive: true})
  await mkdir(path.join(fixtureRoot, 'apps', 'admin'))
  await mkdir(path.join(fixtureRoot, 'apps', 'web', 'pages'))
  await writeFile(path.join(fixtureRoot, 'apps', 'web', 'pages', 'about.tsx'), '')
})

afterAll(async () => {
  if (fixtureRoot) await rm(fixtureRoot, {recursive: true, force: true})
})

describe('scoped dependency override compatibility', () => {
  it('keeps Next lint default root resolution', () => {
    expect(getRootDirs({cwd: fixtureRoot, settings: {}})).toEqual([fixtureRoot])
  })

  it('keeps Next lint directory globs, absolute paths, and array settings', () => {
    const expected = ['admin', 'web'].map((name) => path.join(fixtureRoot, 'apps', name).replace(/\\/g, '/'))
    const canonical = (directories: string[]) => directories.map((directory) => path.resolve(directory).replace(/\\/g, '/')).sort()
    expect(canonical(getRootDirs({cwd: fixtureRoot, settings: {next: {rootDir: path.join(fixtureRoot, 'apps', '*')}}})))
      .toEqual(expected)
    expect(canonical(getRootDirs({cwd: fixtureRoot, settings: {next: {rootDir: [
      path.join(fixtureRoot, 'apps', 'web'), 123, path.join(fixtureRoot, 'missing'),
    ]}}}))).toEqual([expected[1]])
    expect(canonical(getRootDirs({cwd: fixtureRoot, settings: {next: {
      rootDir: path.relative(process.cwd(), path.join(fixtureRoot, 'apps', '*')),
    }}}))).toEqual(expected)
  })

  it('still enforces Next routing lint rules with globbed application roots', () => {
    const linter = new Linter()
    const messages = linter.verify('<a href="/about">About</a>', {
      languageOptions: {parserOptions: {ecmaFeatures: {jsx: true}}},
      plugins: {'@next/next': nextPlugin},
      settings: {next: {rootDir: path.join(fixtureRoot, 'apps', '*')}},
      rules: {'@next/next/no-html-link-for-pages': 'error'},
    })
    expect(messages).toEqual([expect.objectContaining({
      ruleId: '@next/next/no-html-link-for-pages', severity: 2,
    })])
  })

  it('preserves Prisma configuration merging without upgrading Prisma', () => {
    expect(deepmerge({datasource: {url: 'first'}, migrations: {path: 'migrations'}}, {
      datasource: {url: 'second'},
    })).toEqual({datasource: {url: 'second'}, migrations: {path: 'migrations'}})
  })

  it('does not exhaust the stack on recursive configuration graphs', () => {
    const left: Record<string, unknown> = {}
    const right: Record<string, unknown> = {}
    left.self = left
    right.self = right
    try {
      deepmerge(left, right)
    } catch (error) {
      expect(error).not.toBeInstanceOf(RangeError)
    }
  })
})
