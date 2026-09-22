import {REVIEWSTACK_LIMITS} from '@/server/reviewstack/contract'

import {packReviewStack, parseTaskEnvelope, validateReviewStack} from './bundle'
import type {
  CliCommand,
  CliFileSystem,
  CliIo,
  CredentialStore,
  ExactTreeValidator,
} from './contracts'
import {loginWithTokenStdin} from './credentials'
import {asSafeCliError, CliError} from './errors'
import {LocalGitExactTreeValidator} from './git-validator'
import type {AgentTaskHttpClient} from './http-client'
import {parseCliArguments} from './parser'

export interface CliServices {
  io: CliIo
  fileSystem: CliFileSystem
  credentials?: CredentialStore
  taskClient: Pick<AgentTaskHttpClient, 'pullTask' | 'taskStatus' | 'pushResult'>
  exactTreeValidator?: ExactTreeValidator
  now?: () => Date
}

function assertTaskActive(expiresAt: string, now: () => Date) {
  if (Date.parse(expiresAt) <= now().getTime()) {
    throw new CliError('TASK_EXPIRED', 'The task has expired. Pull a new task before continuing.')
  }
}

export async function executeCliCommand(command: CliCommand, services: CliServices) {
  if (command.kind === 'auth.login') {
    return loginWithTokenStdin(await services.io.readStdin(), services.credentials)
  }

  if (command.kind === 'task.pull') {
    const response = await services.taskClient.pullTask(command.taskId)
    const task = parseTaskEnvelope(JSON.stringify(response))
    assertTaskActive(task.expiresAt, services.now ?? (() => new Date()))
    if (command.output) {
      await services.fileSystem.writeFile(
        command.output,
        Buffer.from(`${JSON.stringify(task, null, 2)}\n`),
        {mode: 0o600},
      )
    }
    return {task, ...(command.output ? {output: command.output} : {})}
  }

  if (command.kind === 'task.status') {
    return services.taskClient.taskStatus(command.taskId)
  }

  if (command.kind === 'stack.pack') {
    const task = parseTaskEnvelope(await services.fileSystem.readFile(command.taskPath))
    assertTaskActive(task.expiresAt, services.now ?? (() => new Date()))
    const packed = await packReviewStack({
      directory: command.directory,
      task,
      fileSystem: services.fileSystem,
    })
    await services.fileSystem.writeFile(command.output, packed.bundle, {mode: 0o600})
    return {
      output: command.output,
      bundleSha256: packed.sha256,
      members: packed.manifest.members.length + 1,
    }
  }

  if (command.kind === 'stack.validate') {
    const [bundle, taskBody] = await Promise.all([
      services.fileSystem.readFile(command.bundlePath),
      services.fileSystem.readFile(command.taskPath),
    ])
    const task = parseTaskEnvelope(taskBody)
    assertTaskActive(task.expiresAt, services.now ?? (() => new Date()))
    return validateReviewStack({
      bundle,
      task,
      exactTreeValidator:
        services.exactTreeValidator ?? new LocalGitExactTreeValidator(command.repositoryPath),
    })
  }

  const bundle = await services.fileSystem.readFile(command.bundlePath)
  if (bundle.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
    throw new CliError('BUNDLE_INVALID', 'The bundle exceeds the upload-size limit.')
  }
  return services.taskClient.pushResult({
    bundle,
    taskId: command.taskId,
    idempotencyKey: command.idempotencyKey,
  })
}

function printableResult(result: unknown, json: boolean) {
  if (json) return `${JSON.stringify({ok: true, result})}\n`
  if (typeof result === 'object' && result !== null) return `${JSON.stringify(result, null, 2)}\n`
  return `${String(result)}\n`
}

export async function runCli(argv: readonly string[], services: CliServices) {
  const json = argv.includes('--json') || argv.includes('--json-output')
  try {
    const command = parseCliArguments(argv)
    const result = await executeCliCommand(command, services)
    services.io.stdout(printableResult(result, command.json))
    return 0
  } catch (error) {
    const safe = asSafeCliError(error)
    if (json) {
      services.io.stderr(`${JSON.stringify({ok: false, error: {code: safe.code, message: safe.message}})}\n`)
    } else {
      services.io.stderr(`${safe.code}: ${safe.message}\n`)
    }
    return safe.exitCode
  }
}
