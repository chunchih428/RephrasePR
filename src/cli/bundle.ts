import {createHash} from 'node:crypto'
import path from 'node:path'

import {ZipFile} from 'yazl'

import {validateBundleContract} from '@/server/reviewstack/bundle-validator'
import {
  REVIEWSTACK_LIMITS,
  type ReviewStackAgentResult,
  type ReviewStackManifest,
} from '@/server/reviewstack/contract'
import {BundleValidationError, toSafeDiagnostic} from '@/server/reviewstack/errors'

import {CLI_PROTOCOL_VERSION, type AgentTaskEnvelope, type CliFileSystem, type ExactTreeValidator} from './contracts'
import {CliError} from './errors'

const TASK_ID = /^[A-Za-z0-9_.:-]{1,128}$/
const REPOSITORY_PART = /^[A-Za-z0-9_.-]{1,100}$/
const SHA = /^[a-f0-9]{40}$/
const FIXED_ZIP_TIME = new Date('2000-01-01T00:00:00.000Z')
const TASK_KEYS = new Set([
  'protocolVersion',
  'taskId',
  'capability',
  'repository',
  'pullRequestNumber',
  'reviewRoundId',
  'baseSha',
  'originalHeadSha',
  'classificationPolicyRef',
  'schemaReferences',
  'resultArchive',
  'expiresAt',
])

function sha256(body: Buffer) {
  return createHash('sha256').update(body).digest('hex')
}

function objectValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function absoluteUri(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const parsed = new URL(value)
    return (
      Boolean(parsed.protocol) &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash
    )
  } catch {
    return false
  }
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every((key) => key in value)
}

export function parseTaskEnvelope(body: Buffer | string): AgentTaskEnvelope {
  let value: unknown
  try {
    value = JSON.parse(Buffer.isBuffer(body) ? body.toString('utf8') : body)
  } catch {
    throw new CliError('PROTOCOL_UNSUPPORTED', 'The task file is not valid JSON.')
  }
  if (!objectValue(value) || value.protocolVersion !== CLI_PROTOCOL_VERSION) {
    throw new CliError('PROTOCOL_UNSUPPORTED', 'The task protocol version is not supported.')
  }
  const repository = value.repository
  const schemaReferences = value.schemaReferences
  const resultArchive = value.resultArchive
  if (
    Object.keys(value).some((key) => !TASK_KEYS.has(key)) ||
    !TASK_ID.test(String(value.taskId ?? '')) ||
    value.capability !== 'generate_stack' ||
    !objectValue(repository) ||
    !exactKeys(repository, ['owner', 'name']) ||
    !REPOSITORY_PART.test(String(repository.owner ?? '')) ||
    !REPOSITORY_PART.test(String(repository.name ?? '')) ||
    !Number.isInteger(value.pullRequestNumber) ||
    Number(value.pullRequestNumber) < 1 ||
    Number(value.pullRequestNumber) > 2147483647 ||
    !TASK_ID.test(String(value.reviewRoundId ?? '')) ||
    !SHA.test(String(value.baseSha ?? '')) ||
    !SHA.test(String(value.originalHeadSha ?? '')) ||
    !absoluteUri(value.classificationPolicyRef) ||
    !objectValue(schemaReferences) ||
    !exactKeys(schemaReferences, ['task', 'result', 'manifest']) ||
    !absoluteUri(schemaReferences.task) ||
    !absoluteUri(schemaReferences.result) ||
    !absoluteUri(schemaReferences.manifest) ||
    (resultArchive !== undefined &&
      (!objectValue(resultArchive) ||
        !exactKeys(resultArchive, ['mediaType', 'format', 'fileExtension']) ||
        resultArchive.mediaType !== 'application/zip' ||
        resultArchive.format !== 'zip' ||
        resultArchive.fileExtension !== '.reviewstack')) ||
    typeof value.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(value.expiresAt))
  ) {
    throw new CliError('PROTOCOL_UNSUPPORTED', 'The task envelope is missing a required exact-SHA binding.')
  }
  return value as unknown as AgentTaskEnvelope
}

function parseResult(body: Buffer) {
  try {
    return JSON.parse(body.toString('utf8')) as ReviewStackAgentResult & {
      target?: {
        repository: AgentTaskEnvelope['repository']
        pullRequestNumber: number
        reviewRoundId: string
        baseSha: string
        originalHeadSha: string
      }
    }
  } catch {
    throw new CliError('BUNDLE_INVALID', 'agent-result.json is not valid JSON.')
  }
}

function archiveBuffer(zip: ZipFile) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk))
    zip.outputStream.once('error', reject)
    zip.outputStream.once('end', () => resolve(Buffer.concat(chunks)))
  })
}

function assertSafeDirectory(entries: Awaited<ReturnType<CliFileSystem['listTree']>>, patches: string[]) {
  const allowed = new Set(['agent-result.json', 'commits', ...patches])
  for (const entry of entries) {
    if (!allowed.has(entry.path)) {
      throw new CliError('BUNDLE_INVALID', 'The stack directory contains an unexpected member.', {
        member: entry.path,
      })
    }
    if (entry.kind === 'symbolic-link' || entry.kind === 'other') {
      throw new CliError('BUNDLE_INVALID', 'The stack directory contains an unsafe member.', {
        member: entry.path,
      })
    }
    if (entry.path === 'commits' && entry.kind !== 'directory') {
      throw new CliError('BUNDLE_INVALID', 'The commits member must be a directory.')
    }
    if (entry.path !== 'commits' && entry.kind !== 'file') {
      throw new CliError('BUNDLE_INVALID', 'The stack directory layout is invalid.', {
        member: entry.path,
      })
    }
  }
  for (const expected of allowed) {
    if (!entries.some((entry) => entry.path === expected)) {
      throw new CliError('BUNDLE_INVALID', 'The stack directory is missing a required member.', {
        member: expected,
      })
    }
  }
}

export async function packReviewStack(input: {
  directory: string
  task: AgentTaskEnvelope
  fileSystem: CliFileSystem
}) {
  const sourceResultBody = await input.fileSystem.readFile(path.join(input.directory, 'agent-result.json'))
  const result = parseResult(sourceResultBody)
  if (result.taskId !== input.task.taskId) {
    throw new CliError('BUNDLE_INVALID', 'The result task ID does not match the task envelope.')
  }
  if (!Array.isArray(result.stack?.commits) || result.stack.commits.length < 1) {
    throw new CliError('BUNDLE_INVALID', 'The result does not contain any Reframed Commits.')
  }
  const taskTarget = {
    repository: input.task.repository,
    pullRequestNumber: input.task.pullRequestNumber,
    reviewRoundId: input.task.reviewRoundId,
    baseSha: input.task.baseSha,
    originalHeadSha: input.task.originalHeadSha,
  }
  if (result.target && JSON.stringify(result.target) !== JSON.stringify(taskTarget)) {
    throw new CliError('BUNDLE_INVALID', 'The result target does not match the task exact-SHA binding.')
  }
  result.target = taskTarget
  const resultBody = Buffer.from(`${JSON.stringify(result, null, 2)}\n`)

  const patchPaths = result.stack.commits.map((commit, index) => {
    const expected = `commits/${String(index + 1).padStart(3, '0')}.patch`
    if (commit.patchPath !== expected) {
      throw new CliError('BUNDLE_INVALID', 'Patch paths must be sequential and canonical.', {
        sequence: index + 1,
      })
    }
    return expected
  })
  await assertSafeDirectory(await input.fileSystem.listTree(input.directory), patchPaths)

  const members = new Map<string, Buffer>([['agent-result.json', resultBody]])
  for (const memberPath of patchPaths) {
    const body = await input.fileSystem.readFile(
      path.join(input.directory, ...memberPath.split('/')),
    )
    if (body.byteLength === 0 || body.byteLength > REVIEWSTACK_LIMITS.memberBytes) {
      throw new CliError('BUNDLE_INVALID', 'A patch is empty or exceeds the member-size limit.', {
        member: memberPath,
      })
    }
    members.set(memberPath, body)
  }

  const manifest: ReviewStackManifest & {reviewRoundId: string} = {
    protocolVersion: CLI_PROTOCOL_VERSION,
    kind: 'review-stack',
    repository: {...input.task.repository},
    pullRequestNumber: input.task.pullRequestNumber,
    reviewRoundId: input.task.reviewRoundId,
    baseSha: input.task.baseSha,
    originalHeadSha: input.task.originalHeadSha,
    resultPath: 'agent-result.json',
    members: [...members].map(([memberPath, body]) => ({
      path: memberPath,
      sha256: sha256(body),
      byteLength: body.byteLength,
    })),
  }
  const manifestBody = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)
  const zip = new ZipFile()
  const complete = archiveBuffer(zip)
  zip.addBuffer(manifestBody, 'manifest.json', {mtime: FIXED_ZIP_TIME, mode: 0o100644})
  for (const [memberPath, body] of members) {
    zip.addBuffer(body, memberPath, {mtime: FIXED_ZIP_TIME, mode: 0o100644})
  }
  zip.end()
  const bundle = await complete
  if (bundle.byteLength > REVIEWSTACK_LIMITS.compressedBytes) {
    throw new CliError('BUNDLE_INVALID', 'The packed bundle exceeds the upload-size limit.')
  }

  try {
    await validateBundleContract(bundle, {
      owner: input.task.repository.owner,
      repository: input.task.repository.name,
      pullRequestNumber: input.task.pullRequestNumber,
      baseSha: input.task.baseSha,
      originalHeadSha: input.task.originalHeadSha,
    }, input.task.taskId)
  } catch (error) {
    const diagnostic = toSafeDiagnostic(error)
    throw new CliError('BUNDLE_INVALID', diagnostic.message, {diagnosticCode: diagnostic.code})
  }
  return {bundle, sha256: sha256(bundle), manifest}
}

export async function validateReviewStack(input: {
  bundle: Buffer
  task: AgentTaskEnvelope
  exactTreeValidator?: ExactTreeValidator
}) {
  try {
    const validated = await validateBundleContract(input.bundle, {
      owner: input.task.repository.owner,
      repository: input.task.repository.name,
      pullRequestNumber: input.task.pullRequestNumber,
      baseSha: input.task.baseSha,
      originalHeadSha: input.task.originalHeadSha,
    }, input.task.taskId)
    const manifestRound = (validated.manifest as ReviewStackManifest & {reviewRoundId?: string}).reviewRoundId
    if (manifestRound && manifestRound !== input.task.reviewRoundId) {
      throw new CliError('BUNDLE_INVALID', 'The bundle targets a different Review Round.')
    }
    const tree = input.exactTreeValidator
      ? await input.exactTreeValidator.validate(validated)
      : undefined
    return {
      valid: true as const,
      bundleSha256: sha256(input.bundle),
      contractValidated: true as const,
      exactTreeValidated: Boolean(tree),
      ...(tree ? {finalTreeSha: tree.finalTreeSha} : {}),
    }
  } catch (error) {
    if (error instanceof CliError) throw error
    if (error instanceof BundleValidationError) {
      throw new CliError('BUNDLE_INVALID', error.diagnostic.message, {
        diagnosticCode: error.diagnostic.code,
      })
    }
    throw new CliError('BUNDLE_INVALID', 'Local bundle validation failed.')
  }
}
