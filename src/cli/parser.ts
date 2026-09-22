import type {CliCommand} from './contracts'
import {CliError} from './errors'

interface ParsedArguments {
  positionals: string[]
  flags: Map<string, string | true>
  json: boolean
}

function invalid(message: string): never {
  throw new CliError('CLI_USAGE_INVALID', message)
}

function splitArguments(values: readonly string[]): ParsedArguments {
  const positionals: string[] = []
  const flags = new Map<string, string | true>()
  let json = false

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index]
    if (value === '--json' || value === '--json-output') {
      json = true
      continue
    }
    if (!value.startsWith('--')) {
      positionals.push(value)
      continue
    }
    if (value === '--token' || value.startsWith('--token=')) {
      invalid('Tokens may only be supplied through --token-stdin.')
    }
    const separator = value.indexOf('=')
    const name = separator === -1 ? value : value.slice(0, separator)
    let flagValue: string | true = separator === -1 ? true : value.slice(separator + 1)
    if (flagValue === true && values[index + 1] && !values[index + 1].startsWith('--')) {
      flagValue = values[index + 1]
      index += 1
    }
    if (flags.has(name)) invalid(`Flag ${name} was provided more than once.`)
    flags.set(name, flagValue)
  }
  return {positionals, flags, json}
}

function stringFlag(flags: Map<string, string | true>, name: string, required = false) {
  const value = flags.get(name)
  if (value === true) invalid(`Flag ${name} requires a value.`)
  if (required && !value) invalid(`Flag ${name} is required.`)
  return value || undefined
}

function assertOnlyFlags(flags: Map<string, string | true>, allowed: readonly string[]) {
  for (const name of flags.keys()) {
    if (!allowed.includes(name)) invalid(`Unknown flag ${name}.`)
  }
}

function assertPositionals(values: readonly string[], count: number, usage: string) {
  if (values.length !== count) invalid(`Usage: ${usage}`)
}

export function parseCliArguments(argv: readonly string[]): CliCommand {
  const [group, action, ...rest] = argv
  if (!group || !action) invalid('Expected a command group and action.')
  const parsed = splitArguments(rest)

  if (group === 'auth' && action === 'login') {
    assertPositionals(parsed.positionals, 0, 'review-stack auth login --token-stdin')
    assertOnlyFlags(parsed.flags, ['--token-stdin'])
    if (parsed.flags.get('--token-stdin') !== true) {
      invalid('auth login requires --token-stdin; tokens are never accepted as arguments.')
    }
    return {kind: 'auth.login', tokenStdin: true, json: parsed.json}
  }

  if (group === 'task' && action === 'pull') {
    assertPositionals(parsed.positionals, 1, 'review-stack task pull <task-id> [--output task.json]')
    assertOnlyFlags(parsed.flags, ['--output'])
    return {
      kind: 'task.pull',
      taskId: parsed.positionals[0],
      output: stringFlag(parsed.flags, '--output'),
      json: parsed.json,
    }
  }

  if (group === 'task' && action === 'status') {
    assertPositionals(parsed.positionals, 1, 'review-stack task status <task-id>')
    assertOnlyFlags(parsed.flags, [])
    return {kind: 'task.status', taskId: parsed.positionals[0], json: parsed.json}
  }

  if (group === 'stack' && action === 'pack') {
    assertPositionals(
      parsed.positionals,
      1,
      'review-stack stack pack <directory> --task task.json --output stack.reviewstack',
    )
    assertOnlyFlags(parsed.flags, ['--task', '--output'])
    return {
      kind: 'stack.pack',
      directory: parsed.positionals[0],
      taskPath: stringFlag(parsed.flags, '--task', true)!,
      output: stringFlag(parsed.flags, '--output', true)!,
      json: parsed.json,
    }
  }

  if (group === 'stack' && action === 'validate') {
    assertPositionals(
      parsed.positionals,
      1,
      'review-stack stack validate <bundle.reviewstack> --task task.json --repository <path>',
    )
    assertOnlyFlags(parsed.flags, ['--task', '--repository'])
    return {
      kind: 'stack.validate',
      bundlePath: parsed.positionals[0],
      taskPath: stringFlag(parsed.flags, '--task', true)!,
      repositoryPath: stringFlag(parsed.flags, '--repository', true)!,
      json: parsed.json,
    }
  }

  if (group === 'stack' && action === 'push') {
    assertPositionals(parsed.positionals, 1, 'review-stack stack push <bundle.reviewstack> --task-id <id>')
    assertOnlyFlags(parsed.flags, ['--task-id', '--idempotency-key'])
    return {
      kind: 'stack.push',
      bundlePath: parsed.positionals[0],
      taskId: stringFlag(parsed.flags, '--task-id', true)!,
      idempotencyKey: stringFlag(parsed.flags, '--idempotency-key'),
      json: parsed.json,
    }
  }

  invalid(`Unknown command ${group} ${action}.`)
}
