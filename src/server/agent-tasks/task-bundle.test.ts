import yauzl, {type Entry, type ZipFile} from 'yauzl'
import {describe, expect, it} from 'vitest'

import {createTaskBundle} from './task-bundle'
import type {AgentTaskEnvelope} from './types'

const task: AgentTaskEnvelope = {
  protocolVersion: '1.0',
  taskId: 'task_contract_fixture',
  capability: 'generate_stack',
  repository: {owner: 'octo-labs', name: 'checkout-platform'},
  pullRequestNumber: 184,
  reviewRoundId: 'round-contract',
  baseSha: '1'.repeat(40),
  originalHeadSha: '2'.repeat(40),
  classificationPolicyRef: 'https://reviewstack.local/policies/classification/default/1.0',
  schemaReferences: {
    task: 'https://reviewstack.local/schemas/agent/v1/task.schema.json',
    result: 'https://reviewstack.local/schemas/reviewstack/v1/agent-result.schema.json',
    manifest: 'https://reviewstack.local/schemas/reviewstack/v1/manifest.schema.json',
  },
  resultArchive: {mediaType: 'application/zip', format: 'zip', fileExtension: '.reviewstack'},
  expiresAt: '2026-09-21T13:00:00.000Z',
}

function open(body: Buffer) {
  return new Promise<ZipFile>((resolve, reject) => {
    yauzl.fromBuffer(body, {lazyEntries: true, decodeStrings: true}, (error, archive) => {
      if (error || !archive) reject(error ?? new Error('ZIP could not be opened.'))
      else resolve(archive)
    })
  })
}

function next(archive: ZipFile) {
  return new Promise<Entry | null>((resolve, reject) => {
    archive.once('entry', resolve)
    archive.once('end', () => resolve(null))
    archive.once('error', reject)
    archive.readEntry()
  })
}

function read(archive: ZipFile, entry: Entry) {
  return new Promise<Buffer>((resolve, reject) => {
    archive.openReadStream(entry, (error, stream) => {
      if (error || !stream) return reject(error ?? new Error('ZIP member could not be read.'))
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => chunks.push(chunk))
      stream.once('error', reject)
      stream.once('end', () => resolve(Buffer.concat(chunks)))
    })
  })
}

describe('createTaskBundle', () => {
  it('creates a deterministic, data-only, non-executable task.json ZIP', async () => {
    const first = await createTaskBundle(task)
    const second = await createTaskBundle(task)
    expect(first.equals(second)).toBe(true)

    const archive = await open(first)
    const entry = await next(archive)
    expect(entry?.fileName).toBe('task.json')
    const mode = (entry!.externalFileAttributes >>> 16) & 0o177777
    expect(mode & 0o111).toBe(0)
    expect(mode & 0o170000).toBe(0o100000)
    const body = await read(archive, entry!)
    expect(JSON.parse(body.toString('utf8'))).toEqual(task)
    expect(body.toString('utf8')).not.toMatch(/rst_task_|Authorization|diff --git|PRIVATE SOURCE/)
    expect(await next(archive)).toBeNull()
    archive.close()
  })
})
