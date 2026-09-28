import {createHash} from 'node:crypto'

import Ajv2020, {type ErrorObject} from 'ajv/dist/2020.js'

import resultSchema from '../../../schemas/reviewstack/v1/agent-result.schema.json'
import manifestSchema from '../../../schemas/reviewstack/v1/manifest.schema.json'
import {inspectReviewStackArchive} from './archive'
import type {
  FixtureBinding,
  ReviewStackAgentResult,
  ReviewStackManifest,
  ValidatedBundle,
} from './contract'
import {BundleValidationError} from './errors'

const ajv = new Ajv2020({allErrors: true, strict: true})
const validateManifestSchema = ajv.compile<ReviewStackManifest>(manifestSchema)
const validateResultSchema = ajv.compile<ReviewStackAgentResult>(resultSchema)

function parseJson(member: string, body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    throw new BundleValidationError('SCHEMA_INVALID', `${member} is not valid JSON.`, {member})
  }
}

function firstSchemaError(errors: ErrorObject[] | null | undefined) {
  const error = errors?.[0]
  return error ? `${error.instancePath || '/'} ${error.message ?? 'is invalid'}` : 'Schema validation failed.'
}

function sha256(body: Buffer) {
  return createHash('sha256').update(body).digest('hex')
}

function assertProtocol(value: unknown, member: string) {
  if (
    typeof value === 'object' &&
    value !== null &&
    'protocolVersion' in value &&
    (value as {protocolVersion?: unknown}).protocolVersion !== '1.0'
  ) {
    throw new BundleValidationError(
      'PROTOCOL_UNSUPPORTED',
      'This Review Stack protocol version is not supported.',
      {member, supported: '1.0'},
    )
  }
}

function assertBinding(manifest: ReviewStackManifest, binding: FixtureBinding) {
  const matches =
    manifest.repository.owner === binding.owner &&
    manifest.repository.name === binding.repository &&
    manifest.pullRequestNumber === binding.pullRequestNumber &&
    manifest.baseSha === binding.baseSha &&
    manifest.originalHeadSha === binding.originalHeadSha
  if (!matches) {
    throw new BundleValidationError(
      'SHA_BINDING_MISMATCH',
      'The bundle does not target this fixture pull request and exact Base/Head pair.',
      {
        expectedBaseSha: binding.baseSha,
        expectedHeadSha: binding.originalHeadSha,
        declaredBaseSha: manifest.baseSha,
        declaredHeadSha: manifest.originalHeadSha,
      },
    )
  }
}

const nonEnglishGuideScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

function assertEnglishGuides(result: ReviewStackAgentResult) {
  for (const commit of result.stack.commits) {
    const guideText = [
      commit.readerGuide.summary,
      commit.readerGuide.whyItMatters,
      ...commit.readerGuide.concepts.flatMap((concept) => [concept.term, concept.explanation]),
      ...commit.fileGuides.flatMap((guide) => [
        guide.summary,
        ...guide.implementationDetails.flatMap((detail) => [detail.subject, detail.explanation]),
        ...guide.reviewFocus,
      ]),
    ].filter((value): value is string => typeof value === 'string')
    if (guideText.some((value) => nonEnglishGuideScript.test(value))) {
      throw new BundleValidationError(
        'SCHEMA_INVALID',
        'Reader guides and file guides must be written in English.',
        {sequence: commit.sequence, member: 'agent-result.json'},
      )
    }
  }
}

function assertMembers(
  manifest: ReviewStackManifest,
  result: ReviewStackAgentResult,
  members: ReadonlyMap<string, Buffer>,
) {
  const declared = new Map<string, ReviewStackManifest['members'][number]>()
  for (const member of manifest.members) {
    if (declared.has(member.path)) {
      throw new BundleValidationError('SCHEMA_INVALID', 'The manifest declares a member twice.', {
        member: member.path,
      })
    }
    declared.set(member.path, member)
  }

  const expectedArchiveMembers = new Set(['manifest.json', ...declared.keys()])
  for (const member of members.keys()) {
    if (!expectedArchiveMembers.has(member)) {
      throw new BundleValidationError(
        'ARCHIVE_UNEXPECTED_MEMBER',
        'The archive contains a member not declared by the manifest.',
        {member},
      )
    }
  }
  for (const [memberPath, declaration] of declared) {
    const body = members.get(memberPath)
    if (!body) {
      throw new BundleValidationError('ARCHIVE_UNEXPECTED_MEMBER', 'A declared member is missing.', {
        member: memberPath,
      })
    }
    const actualChecksum = sha256(body)
    if (body.byteLength !== declaration.byteLength || actualChecksum !== declaration.sha256) {
      throw new BundleValidationError('CHECKSUM_MISMATCH', 'A bundle member checksum is invalid.', {
        member: memberPath,
        expectedSha256: declaration.sha256,
        actualSha256: actualChecksum,
      })
    }
  }

  const seenCommitIds = new Set<string>()
  result.stack.commits.forEach((commit, index) => {
    const expectedSequence = index + 1
    const expectedPatchPath = `commits/${String(expectedSequence).padStart(3, '0')}.patch`
    const patchDeclaration = declared.get(commit.patchPath)
    if (
      commit.sequence !== expectedSequence ||
      commit.patchPath !== expectedPatchPath ||
      !patchDeclaration ||
      patchDeclaration.sha256 !== commit.patchSha256
    ) {
      throw new BundleValidationError(
        'PATCH_SEQUENCE_INVALID',
        'Commit order, patch path, or patch checksum declaration is inconsistent.',
        {sequence: expectedSequence, member: commit.patchPath},
      )
    }
    for (const dependency of commit.dependencies) {
      if (!seenCommitIds.has(dependency)) {
        throw new BundleValidationError(
          'PATCH_SEQUENCE_INVALID',
          'A commit dependency must refer to an earlier commit in the same stack.',
          {sequence: expectedSequence, dependency},
        )
      }
    }
    seenCommitIds.add(commit.id)
  })

  if (seenCommitIds.size !== result.stack.commits.length) {
    throw new BundleValidationError('PATCH_SEQUENCE_INVALID', 'Commit IDs must be unique.')
  }
  if (declared.size !== result.stack.commits.length + 1 || !declared.has('agent-result.json')) {
    throw new BundleValidationError(
      'ARCHIVE_UNEXPECTED_MEMBER',
      'The manifest must declare exactly one result and one patch for every commit.',
    )
  }
}

export async function validateBundleContract(
  body: Buffer,
  binding: FixtureBinding,
  expectedTaskId?: string,
): Promise<ValidatedBundle> {
  const members = await inspectReviewStackArchive(body)
  const manifestValue = parseJson('manifest.json', members.get('manifest.json')!)
  assertProtocol(manifestValue, 'manifest.json')
  if (!validateManifestSchema(manifestValue)) {
    throw new BundleValidationError('SCHEMA_INVALID', 'manifest.json does not match schema.', {
      member: 'manifest.json',
      issue: firstSchemaError(validateManifestSchema.errors),
    })
  }
  assertBinding(manifestValue, binding)

  const resultBody = members.get(manifestValue.resultPath)
  if (!resultBody) {
    throw new BundleValidationError('ARCHIVE_UNEXPECTED_MEMBER', 'agent-result.json is missing.')
  }
  const resultValue = parseJson(manifestValue.resultPath, resultBody)
  assertProtocol(resultValue, manifestValue.resultPath)
  if (!validateResultSchema(resultValue)) {
    throw new BundleValidationError('SCHEMA_INVALID', 'agent-result.json does not match schema.', {
      member: manifestValue.resultPath,
      issue: firstSchemaError(validateResultSchema.errors),
    })
  }
  if (expectedTaskId && resultValue.taskId !== expectedTaskId) {
    throw new BundleValidationError(
      'SHA_BINDING_MISMATCH',
      'The result task ID does not match the task that accepted this bundle.',
      {expectedTaskId, declaredTaskId: resultValue.taskId},
    )
  }
  assertEnglishGuides(resultValue)
  assertMembers(manifestValue, resultValue, members)
  return {manifest: manifestValue, result: resultValue, members}
}
