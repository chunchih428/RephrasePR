import {spawnSync} from 'node:child_process'
import {mkdtemp, mkdir, readFile, writeFile, copyFile, rm, stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterEach, describe, expect, it} from 'vitest'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})
async function project() {
  const root = await mkdtemp(path.join(tmpdir(), 'review-stack-local-setup-'))
  roots.push(root)
  await mkdir(path.join(root, 'scripts'))
  await copyFile('scripts/setup-local.mjs', path.join(root, 'scripts/setup-local.mjs'))
  await writeFile(path.join(root, '.env.example'), 'REVIEW_STACK_DEPLOYMENT_TIER=local\n')
  const fakeNpm = path.join(root, 'npm-stub.cjs')
  await writeFile(fakeNpm, "require('node:fs').appendFileSync('commands.jsonl', JSON.stringify(process.argv.slice(2))+'\\n')")
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'npm_execpath'))
  return {root, run: () => spawnSync(process.execPath, ['scripts/setup-local.mjs'], {
    cwd: root, encoding: 'utf8', windowsHide: true, env: {...environment, NODE_ENV: process.env.NODE_ENV, npm_execpath: fakeNpm},
  })}
}
describe('non-destructive local setup', () => {
  it('creates private fixture config and runs locked install/build without database migrations', async () => {
    const {root, run} = await project()
    const result = run()
    expect(result.status, result.stderr).toBe(0)
    expect(await readFile(path.join(root, '.env.local'), 'utf8')).toBe('REVIEW_STACK_DEPLOYMENT_TIER=local\n')
    expect((await readFile(path.join(root, 'commands.jsonl'), 'utf8')).trim().split('\n').map((value) => JSON.parse(value)))
      .toEqual([['ci', '--legacy-peer-deps'], ['run', 'build']])
    if (process.platform !== 'win32') expect((await stat(path.join(root, '.env.local'))).mode & 0o777).toBe(0o600)
  })
  it.each(['.env.local', '.env'])('preserves existing %s without creating an overriding file or printing values', async (filename) => {
    const {root, run} = await project()
    await writeFile(path.join(root, filename), 'PRIVATE_SETTING=synthetic-preserved-value\n')
    const result = run()
    expect(result.status, result.stderr).toBe(0)
    expect(await readFile(path.join(root, filename), 'utf8')).toBe('PRIVATE_SETTING=synthetic-preserved-value\n')
    expect(result.stdout + result.stderr).not.toContain('synthetic-preserved-value')
    if (filename === '.env') await expect(stat(path.join(root, '.env.local'))).rejects.toMatchObject({code: 'ENOENT'})
  })
})
