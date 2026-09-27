import {createHash} from 'node:crypto'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {ZipFile} from 'yazl'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {inspectReviewStackArchive} from './archive'
import {validateBundleContract} from './bundle-validator'
import {
  changedIndexContainsUnsafeMode,
  fixtureBinding,
  validateGitSequence,
} from './git-validator'

const temporaryRoots: string[] = []

describe('changed index safety', () => {
  it('rejects unsafe modes only when they occur in changed entries', () => {
    expect(changedIndexContainsUnsafeMode(
      ':100644 100644 abc def M\0changed.ts\0',
    )).toBe(false)
    expect(changedIndexContainsUnsafeMode(
      ':100644 120000 abc def T\0new-link\0',
    )).toBe(true)
    expect(changedIndexContainsUnsafeMode(
      ':100644 160000 abc def T\0new-gitlink\0',
    )).toBe(true)
  })
})

async function zipMembers(
  members: ReadonlyMap<string, Buffer>,
  modes: ReadonlyMap<string, number> = new Map(),
) {
  const zip = new ZipFile()
  const chunks: Buffer[] = []
  const complete = new Promise<Buffer>((resolve, reject) => {
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk))
    zip.outputStream.once('error', reject)
    zip.outputStream.once('end', () => resolve(Buffer.concat(chunks)))
  })
  for (const [name, body] of members) {
    zip.addBuffer(body, name, {mode: modes.get(name) ?? 0o100644})
  }
  zip.end()
  return complete
}

async function testDataRoot() {
  const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-validator-test-'))
  temporaryRoots.push(root)
  vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
  return root
}

async function producerBundle(taskId: string, generatorName: string) {
  const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
  const members = await inspectReviewStackArchive(original)
  const result = JSON.parse(members.get('agent-result.json')!.toString('utf8'))
  const manifest = JSON.parse(members.get('manifest.json')!.toString('utf8'))
  result.taskId = taskId
  result.generator.name = generatorName
  members.set('agent-result.json', Buffer.from(`${JSON.stringify(result, null, 2)}\n`))
  for (const declaration of manifest.members) {
    const memberBody = members.get(declaration.path)!
    declaration.sha256 = createHash('sha256').update(memberBody).digest('hex')
    declaration.byteLength = memberBody.byteLength
  }
  members.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`))
  return zipMembers(members)
}

afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})

describe('Review Stack bundle validation', () => {
  it('reconstructs the fixture head tree from sequential patches', async () => {
    await testDataRoot()
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const bundle = await validateBundleContract(body, fixtureBinding)
    const result = await validateGitSequence(bundle, 'test-stack')

    expect(result.finalTreeSha).toBe('5e4993f971ebc7f386da9f01200003b7da9ecbaa')
    expect(result.workspace.activeStack.verifiedTree).toBe(true)
    expect(result.workspace.activeStack.commits.map((commit) => commit.level)).toEqual([
      'high',
      'uncertain',
      'low',
    ])
    expect(result.workspace.activeStack.commits.every((commit) => commit.files.length > 0)).toBe(true)
    expect(result.workspace.activeStack.commits.every((commit) => commit.readerGuide?.summary)).toBe(true)
    expect(result.workspace.activeStack.commits.every((commit) =>
      commit.files.map((file) => file.path).join('\n') === commit.fileGuides?.map((guide) => guide.path).join('\n'),
    )).toBe(true)
  })

  it('normalizes two independent producers through the same validation and view path', async () => {
    await testDataRoot()
    const producerA = await validateBundleContract(
      await producerBundle('producer-a-task', 'Fixture producer A'),
      fixtureBinding,
      'producer-a-task',
    )
    const producerB = await validateBundleContract(
      await producerBundle('producer-b-task', 'Fixture producer B'),
      fixtureBinding,
      'producer-b-task',
    )
    const [resultA, resultB] = await Promise.all([
      validateGitSequence(producerA, 'producer-a-stack'),
      validateGitSequence(producerB, 'producer-b-stack'),
    ])

    expect(resultA.finalTreeSha).toBe(resultB.finalTreeSha)
    expect(resultA.workspace.activeStack.commits).toEqual(resultB.workspace.activeStack.commits)
    expect(resultA.workspace.repository).toEqual(resultB.workspace.repository)
    expect(resultA.workspace.pullRequest).toEqual(resultB.workspace.pullRequest)
    expect(resultA.workspace.activeStack.generator).not.toBe(resultB.workspace.activeStack.generator)
  })

  it('rejects a member whose bytes do not match its declared checksum', async () => {
    const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const members = await inspectReviewStackArchive(original)
    members.set('commits/001.patch', Buffer.from('not the declared patch\n'))
    const modified = await zipMembers(members)

    await expect(validateBundleContract(modified, fixtureBinding)).rejects.toMatchObject({
      diagnostic: {code: 'CHECKSUM_MISMATCH'},
    })
  })

  it('rejects a safe-looking but undeclared archive member', async () => {
    const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const members = await inspectReviewStackArchive(original)
    members.set('commits/999.patch', Buffer.from('unexpected\n'))
    const modified = await zipMembers(members)

    await expect(validateBundleContract(modified, fixtureBinding)).rejects.toMatchObject({
      diagnostic: {code: 'ARCHIVE_UNEXPECTED_MEMBER'},
    })
  })

  it('rejects an executable archive member before schema or patch processing', async () => {
    const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const members = await inspectReviewStackArchive(original)
    const modified = await zipMembers(members, new Map([['commits/001.patch', 0o100755]]))

    await expect(validateBundleContract(modified, fixtureBinding)).rejects.toMatchObject({
      diagnostic: {code: 'ARCHIVE_UNSAFE_MEMBER'},
    })
  })

  it('reports the first patch that cannot apply without publishing a stack', async () => {
    await testDataRoot()
    const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const members = await inspectReviewStackArchive(original)
    const result = JSON.parse(members.get('agent-result.json')!.toString('utf8'))
    const manifest = JSON.parse(members.get('manifest.json')!.toString('utf8'))
    const patchPath = 'commits/001.patch'
    const alteredPatch = Buffer.from(
      members
        .get(patchPath)!
        .toString('utf8')
        .replace('export interface LegacyGateway', 'export interface MissingGateway'),
    )
    members.set(patchPath, alteredPatch)
    result.stack.commits[0].patchSha256 = createHash('sha256').update(alteredPatch).digest('hex')
    members.set('agent-result.json', Buffer.from(`${JSON.stringify(result, null, 2)}\n`))
    for (const declaration of manifest.members) {
      const memberBody = members.get(declaration.path)!
      declaration.sha256 = createHash('sha256').update(memberBody).digest('hex')
      declaration.byteLength = memberBody.byteLength
    }
    members.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`))
    const bundle = await validateBundleContract(await zipMembers(members), fixtureBinding)

    await expect(validateGitSequence(bundle, 'invalid-patch')).rejects.toMatchObject({
      diagnostic: {
        code: 'PATCH_APPLICATION_FAILED',
        details: {sequence: 1, member: patchPath},
      },
    })
  })

  it('fails final-tree verification even when altered patch checksums are self-consistent', async () => {
    await testDataRoot()
    const original = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const members = await inspectReviewStackArchive(original)
    const result = JSON.parse(members.get('agent-result.json')!.toString('utf8'))
    const manifest = JSON.parse(members.get('manifest.json')!.toString('utf8'))
    const lastPatchPath = 'commits/003.patch'
    const alteredPatch = Buffer.from(
      members
        .get(lastPatchPath)!
        .toString('utf8')
        .replace('checkoutInvoice', 'checkoutReceipt'),
    )
    const checksum = createHash('sha256').update(alteredPatch).digest('hex')
    members.set(lastPatchPath, alteredPatch)
    result.stack.commits[2].patchSha256 = checksum
    members.set('agent-result.json', Buffer.from(`${JSON.stringify(result, null, 2)}\n`))
    for (const declaration of manifest.members) {
      const memberBody = members.get(declaration.path)!
      declaration.sha256 = createHash('sha256').update(memberBody).digest('hex')
      declaration.byteLength = memberBody.byteLength
    }
    members.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`))
    const modified = await zipMembers(members)
    const bundle = await validateBundleContract(modified, fixtureBinding)

    await expect(validateGitSequence(bundle, 'invalid-tree')).rejects.toMatchObject({
      diagnostic: {code: 'FINAL_TREE_MISMATCH'},
    })
  })
})
