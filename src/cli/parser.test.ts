import {describe, expect, it} from 'vitest'

import {CliError} from './errors'
import {parseCliArguments} from './parser'

describe('CLI argument parser', () => {
  it('parses stack commands with machine-readable output', () => {
    expect(
      parseCliArguments([
        'stack',
        'pack',
        './output',
        '--task',
        'task.json',
        '--output=stack.reviewstack',
        '--json',
      ]),
    ).toEqual({
      kind: 'stack.pack',
      directory: './output',
      taskPath: 'task.json',
      output: 'stack.reviewstack',
      json: true,
    })
  })

  it('supports an npm-safe JSON output flag', () => {
    expect(parseCliArguments(['task', 'status', 'task-1', '--json-output'])).toMatchObject({
      kind: 'task.status',
      json: true,
    })
  })

  it('only accepts login tokens through stdin', () => {
    expect(parseCliArguments(['auth', 'login', '--token-stdin'])).toEqual({
      kind: 'auth.login',
      tokenStdin: true,
      json: false,
    })
    expect(() => parseCliArguments(['auth', 'login', '--token=secret-secret-secret'])).toThrowError(
      expect.objectContaining<Partial<CliError>>({code: 'CLI_USAGE_INVALID', exitCode: 2}),
    )
  })

  it('rejects unknown and duplicate flags deterministically', () => {
    expect(() =>
      parseCliArguments(['task', 'status', 'task-1', '--output', 'private.json']),
    ).toThrowError(expect.objectContaining<Partial<CliError>>({code: 'CLI_USAGE_INVALID'}))
    expect(() =>
      parseCliArguments([
        'stack',
        'push',
        'stack.reviewstack',
        '--task-id=a',
        '--task-id=b',
      ]),
    ).toThrowError(expect.objectContaining<Partial<CliError>>({code: 'CLI_USAGE_INVALID'}))
  })

  it('requires a local repository for exact-tree validation', () => {
    expect(() =>
      parseCliArguments(['stack', 'validate', 'stack.reviewstack', '--task', 'task.json']),
    ).toThrowError(expect.objectContaining<Partial<CliError>>({code: 'CLI_USAGE_INVALID'}))
    expect(
      parseCliArguments([
        'stack',
        'validate',
        'stack.reviewstack',
        '--task',
        'task.json',
        '--repository',
        '.',
      ]),
    ).toMatchObject({kind: 'stack.validate', repositoryPath: '.'})
  })
})
