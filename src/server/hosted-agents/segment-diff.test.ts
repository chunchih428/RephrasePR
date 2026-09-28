import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterEach, describe, expect, it} from 'vitest'

import {runGit} from '@/server/reviewstack/git-runner'
import {createSegmentedDiff} from './segment-diff'

const DIFF = `diff --git a/src/runtime.cc b/src/runtime.cc
index 1111111..2222222 100644
--- a/src/runtime.cc
+++ b/src/runtime.cc
@@ -1,3 +1,4 @@ RuntimeConfig
 class RuntimeConfig {
+  bool enabled;
 };
 
@@ -40,3 +41,4 @@ ApplyRuntimeConfig
 void ApplyRuntimeConfig() {
+  EnableRuntime();
 }
`

describe('hosted diff segmentation', () => {
  const temporaryDirectories: string[] = []
  afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, {recursive: true, force: true})
    }
  })

  it('catalogs separate hunks in one file as independently assignable segments', () => {
    const segmented = createSegmentedDiff(DIFF, ['src/runtime.cc'])

    expect(segmented.segments).toEqual([
      expect.objectContaining({id: 'segment-0001', path: 'src/runtime.cc', location: 'RuntimeConfig'}),
      expect.objectContaining({id: 'segment-0002', path: 'src/runtime.cc', location: 'ApplyRuntimeConfig'}),
    ])
    const firstPatch = segmented.createPatch(['segment-0001']).toString('utf8')
    const secondPatch = segmented.createPatch(['segment-0002']).toString('utf8')
    expect(firstPatch).toContain('RuntimeConfig')
    expect(firstPatch).not.toContain('ApplyRuntimeConfig')
    expect(secondPatch).toContain('ApplyRuntimeConfig')
    expect(secondPatch).not.toContain('@@ -1,3')
    expect(firstPatch).not.toContain('index 1111111..2222222')
    expect(secondPatch).not.toContain('index 1111111..2222222')
  })

  it('combines selected segments in source order regardless of model ordering', () => {
    const segmented = createSegmentedDiff(DIFF, ['src/runtime.cc'])
    const patch = segmented.createPatch(['segment-0002', 'segment-0001']).toString('utf8')

    expect(patch.indexOf('RuntimeConfig')).toBeLessThan(patch.indexOf('ApplyRuntimeConfig'))
    expect((patch.match(/^diff --git /gm) ?? [])).toHaveLength(1)
  })

  it('produces sequential same-file patches that Git can apply to the exact base', () => {
    const repository = mkdtempSync(path.join(tmpdir(), 'reviewstack-segments-'))
    temporaryDirectories.push(repository)
    mkdirSync(path.join(repository, 'src'))
    const filePath = path.join(repository, 'src', 'runtime.cc')
    const baseLines = Array.from({length: 60}, (_, index) => `line ${index + 1}`)
    const headLines = [...baseLines]
    headLines.splice(3, 0, 'first semantic region')
    headLines.splice(45, 0, 'second semantic region')

    runGit(['init'], {cwd: repository})
    writeFileSync(filePath, `${baseLines.join('\n')}\n`)
    runGit(['add', '--', 'src/runtime.cc'], {cwd: repository})
    runGit([
      '-c', 'user.name=Review Stack',
      '-c', 'user.email=review-stack@example.invalid',
      'commit', '-m', 'base',
    ], {cwd: repository})
    writeFileSync(filePath, `${headLines.join('\n')}\n`)
    const diff = runGit(['diff', '--no-renames', '--unified=3', 'HEAD', '--', 'src/runtime.cc'], {cwd: repository})
    const segmented = createSegmentedDiff(diff, ['src/runtime.cc'])
    expect(segmented.segments).toHaveLength(2)

    runGit(['restore', '--worktree', '--staged', '--', 'src/runtime.cc'], {cwd: repository})
    segmented.segments.forEach((segment, index) => {
      const patchPath = path.join(repository, `segment-${index + 1}.patch`)
      writeFileSync(patchPath, segmented.createPatch([segment.id]))
      runGit(['apply', '--check', '--index', '--', patchPath], {cwd: repository})
      runGit(['apply', '--index', '--', patchPath], {cwd: repository})
    })

    expect(readFileSync(filePath, 'utf8')).toBe(`${headLines.join('\n')}\n`)
  })
})
