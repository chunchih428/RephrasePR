import {describe, expect, it, vi} from 'vitest'

import type {CliFileSystem, CliIo} from './contracts'
import {runCli} from './runner'

function harness() {
  const output: string[] = []
  const errors: string[] = []
  const io: CliIo = {
    async readStdin() { return '' },
    stdout(value) { output.push(value) },
    stderr(value) { errors.push(value) },
  }
  const fileSystem: CliFileSystem = {
    async readFile() { return Buffer.alloc(0) },
    async writeFile() {},
    async listTree() { return [] },
  }
  return {io, fileSystem, output, errors}
}

describe('CLI runner output', () => {
  it('returns a stable JSON error without reflecting bearer credentials', async () => {
    const fixture = harness()
    const exitCode = await runCli(['task', 'status', 'task-1', '--json-output'], {
      ...fixture,
      taskClient: {
        async taskStatus() {
          throw new Error('upstream reflected Bearer secret-secret-secret-secret')
        },
        pullTask: vi.fn(),
        pushResult: vi.fn(),
      },
    })

    expect(exitCode).toBe(1)
    expect(fixture.output).toEqual([])
    expect(JSON.parse(fixture.errors.join(''))).toEqual({
      ok: false,
      error: {code: 'INTERNAL_ERROR', message: 'The command could not be completed.'},
    })
    expect(fixture.errors.join('')).not.toContain('secret-secret')
  })
})
