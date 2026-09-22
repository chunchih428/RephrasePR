import {execFile} from 'node:child_process'
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {promisify} from 'node:util'

import {afterEach, describe, expect, it} from 'vitest'

import {inspectReviewStackArchive} from '@/server/reviewstack/archive'
import {fixtureBinding} from '@/server/reviewstack/git-validator'

import {packReviewStack, parseTaskEnvelope, validateReviewStack} from './bundle'
import type {AgentTaskEnvelope} from './contracts'
import {CliError} from './errors'
import {NodeCliFileSystem} from './file-system'
import {LocalGitExactTreeValidator} from './git-validator'

const temporaryRoots: string[] = []
const fileSystem = new NodeCliFileSystem()
const execFileAsync = promisify(execFile)

function task(): AgentTaskEnvelope {
  return {
    protocolVersion: '1.0',
    taskId: 'task-fixture-1',
    capability: 'generate_stack',
    repository: {owner: fixtureBinding.owner, name: fixtureBinding.repository},
    pullRequestNumber: fixtureBinding.pullRequestNumber,
    reviewRoundId: 'round-fixture-1',
    baseSha: fixtureBinding.baseSha,
    originalHeadSha: fixtureBinding.originalHeadSha,
    classificationPolicyRef: 'https://reviewstack.local/policies/default/1.0',
    schemaReferences: {
      task: 'https://reviewstack.local/schemas/agent/v1/task.schema.json',
      result: 'https://reviewstack.local/schemas/reviewstack/v1/agent-result.schema.json',
      manifest: 'https://reviewstack.local/schemas/reviewstack/v1/manifest.schema.json',
    },
    resultArchive: {
      mediaType: 'application/zip',
      format: 'zip',
      fileExtension: '.reviewstack',
    },
    expiresAt: '2100-01-01T00:00:00.000Z',
  }
}

async function stackDirectory() {
  const root = await mkdtemp(path.join(tmpdir(), 'review-stack-cli-'))
  temporaryRoots.push(root)
  const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
  const members = await inspectReviewStackArchive(original)
  const result = JSON.parse(members.get('agent-result.json')!.toString('utf8'))
  result.taskId = task().taskId
  await mkdir(path.join(root, 'commits'))
  await writeFile(path.join(root, 'agent-result.json'), `${JSON.stringify(result, null, 2)}\n`)
  for (const [memberPath, body] of members) {
    if (memberPath.startsWith('commits/')) {
      await writeFile(path.join(root, ...memberPath.split('/')), body)
    }
  }
  return root
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})

describe('CLI Review Stack packaging', () => {
  it('creates deterministic, schema-valid bundles from the same input', async () => {
    const directory = await stackDirectory()
    const first = await packReviewStack({directory, task: task(), fileSystem})
    const second = await packReviewStack({directory, task: task(), fileSystem})

    expect(first.bundle.equals(second.bundle)).toBe(true)
    expect(first.sha256).toBe(second.sha256)
    await expect(validateReviewStack({bundle: first.bundle, task: task()})).resolves.toMatchObject({
      valid: true,
      contractValidated: true,
      exactTreeValidated: false,
    })
  })

  it('proves final-tree identity using a disposable clone of local Git objects', async () => {
    const directory = await stackDirectory()
    const root = await mkdtemp(path.join(tmpdir(), 'review-stack-cli-repository-'))
    temporaryRoots.push(root)
    const repository = path.join(root, 'checkout')
    await execFileAsync('git', [
      'clone',
      '--quiet',
      '--',
      path.resolve('fixtures', 'checkout-platform.bundle'),
      repository,
    ])
    const packed = await packReviewStack({directory, task: task(), fileSystem})

    await expect(
      validateReviewStack({
        bundle: packed.bundle,
        task: task(),
        exactTreeValidator: new LocalGitExactTreeValidator(repository),
      }),
    ).resolves.toMatchObject({
      valid: true,
      contractValidated: true,
      exactTreeValidated: true,
      finalTreeSha: expect.stringMatching(/^[a-f0-9]{40}$/),
    })
  })

  it('rejects unexpected directory content before packaging', async () => {
    const directory = await stackDirectory()
    await writeFile(path.join(directory, 'run-agent.sh'), '#!/bin/sh\n')

    await expect(packReviewStack({directory, task: task(), fileSystem})).rejects.toMatchObject({
      code: 'BUNDLE_INVALID',
      details: {member: 'run-agent.sh'},
    } satisfies Partial<CliError>)
  })

  it('requires an exact-SHA task binding', () => {
    const invalid = {...task(), originalHeadSha: 'HEAD'}
    expect(() => parseTaskEnvelope(JSON.stringify(invalid))).toThrowError(
      expect.objectContaining<Partial<CliError>>({code: 'PROTOCOL_UNSUPPORTED'}),
    )
  })

  it('rejects non-canonical task properties, including embedded credentials', () => {
    expect(() =>
      parseTaskEnvelope(JSON.stringify({...task(), taskToken: 'not-permitted-in-task-data'})),
    ).toThrowError(expect.objectContaining<Partial<CliError>>({code: 'PROTOCOL_UNSUPPORTED'}))
  })
})
