#!/usr/bin/env node

import process from 'node:process'

import type {CliIo, CredentialStore} from './contracts'
import {ExplicitFileCredentialStore} from './credentials'
import {asSafeCliError} from './errors'
import {NodeCliFileSystem} from './file-system'
import {AgentTaskHttpClient} from './http-client'
import {runCli} from './runner'

class UnconfiguredCredentialStore implements CredentialStore {
  async load() {
    return null
  }

  async save() {
    // Login receives an undefined store and reports the more specific configuration error.
  }
}

function processIo(): CliIo {
  return {
    async readStdin() {
      const chunks: Buffer[] = []
      for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
      return Buffer.concat(chunks).toString('utf8')
    },
    stdout(value) {
      process.stdout.write(value)
    },
    stderr(value) {
      process.stderr.write(value)
    },
  }
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
  environment: NodeJS.ProcessEnv = process.env,
) {
  const io = processIo()
  const effectiveArgv =
    environment.npm_config_json_output === 'true' && !argv.includes('--json-output')
      ? [...argv, '--json-output']
      : argv
  try {
    const credentials = environment.REVIEW_STACK_CREDENTIAL_FILE
      ? new ExplicitFileCredentialStore(environment.REVIEW_STACK_CREDENTIAL_FILE)
      : undefined
    const taskClient = new AgentTaskHttpClient(
      environment.REVIEW_STACK_API_BASE ?? 'http://127.0.0.1:3000',
      credentials ?? new UnconfiguredCredentialStore(),
    )
    return await runCli(effectiveArgv, {
      io,
      fileSystem: new NodeCliFileSystem(),
      credentials,
      taskClient,
    })
  } catch (error) {
    const safe = asSafeCliError(error)
    io.stderr(
      effectiveArgv.includes('--json') || effectiveArgv.includes('--json-output')
        ? `${JSON.stringify({ok: false, error: {code: safe.code, message: safe.message}})}\n`
        : `${safe.code}: ${safe.message}\n`,
    )
    return safe.exitCode
  }
}

if (process.argv[1]?.endsWith('main.ts')) {
  void main().then((exitCode) => {
    process.exitCode = exitCode
  })
}
