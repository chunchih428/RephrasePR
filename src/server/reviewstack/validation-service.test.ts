import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, describe, expect, it, vi} from 'vitest'

import {
  activateVerifiedAttempt,
  clearValidationAttemptsForPullRequest,
  createValidationAttempt,
  findLatestVerifiedAttemptForTarget,
  readValidationAttempt,
  readVerifiedOriginalDiff,
  readVerifiedWorkspace,
  restoreClearedValidationAttempts,
} from './attempt-store'
import {runValidationAttempt} from './validation-service'

const temporaryRoots: string[] = []

afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})

describe('local validation attempt lifecycle', () => {
  it('publishes normalized data only after tree verification', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-attempt-test-'))
    temporaryRoots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const {attempt, created} = await createValidationAttempt(body, 'fixture.reviewstack')

    expect(created).toBe(true)
    expect(await readVerifiedWorkspace(attempt.id)).toBeNull()
    await runValidationAttempt(attempt.id)

    const completed = await readValidationAttempt(attempt.id)
    const workspace = await readVerifiedWorkspace(attempt.id)
    const originalDiff = await readVerifiedOriginalDiff(attempt.id)
    expect(completed?.state).toBe('verified')
    expect(completed?.finalTreeSha).toBe('5e4993f971ebc7f386da9f01200003b7da9ecbaa')
    expect(workspace?.activeStack.id).toBe(attempt.id)
    expect(workspace?.activeStack.lifecycle).toBe('draft')
    expect(originalDiff?.length).toBeGreaterThan(0)

    await activateVerifiedAttempt(attempt.id)
    expect((await readVerifiedWorkspace(attempt.id))?.activeStack.lifecycle).toBe('active')
  })

  it('is idempotent for the same bundle bytes', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-attempt-test-'))
    temporaryRoots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const first = await createValidationAttempt(body, 'first.reviewstack')
    const second = await createValidationAttempt(body, 'renamed.reviewstack')

    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    expect(second.attempt.id).toBe(first.attempt.id)
  })

  it('coalesces concurrent uploads of identical bytes', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-attempt-test-'))
    temporaryRoots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const attempts = await Promise.all(
      Array.from({length: 6}, (_, index) =>
        createValidationAttempt(body, `concurrent-${index}.reviewstack`),
      ),
    )

    expect(new Set(attempts.map(({attempt}) => attempt.id)).size).toBe(1)
    expect(attempts.filter(({created}) => created)).toHaveLength(1)
  })

  it('discovers the latest verified draft for one exact PR and SHA target', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-attempt-test-'))
    temporaryRoots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const target = {
      repository: 'octo-labs/checkout-platform',
      pullRequestNumber: 184,
      baseSha: '18f1c0409afbe60d70c1122aa076fa71805bd02a',
      originalHeadSha: '73a4f27e591b702f6502e1868f09c52215e89c85',
    }
    const {attempt} = await createValidationAttempt(body, 'fixture.reviewstack', {target})

    expect(await findLatestVerifiedAttemptForTarget(target)).toBeNull()
    await runValidationAttempt(attempt.id)

    expect((await findLatestVerifiedAttemptForTarget(target))?.id).toBe(attempt.id)
    expect(await findLatestVerifiedAttemptForTarget({...target, pullRequestNumber: 185})).toBeNull()
  })

  it('makes every attempt for a cleared PR undiscoverable without deleting its evidence', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'reviewstack-attempt-test-'))
    temporaryRoots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    const body = await readFile(path.resolve('fixtures', 'valid.reviewstack'))
    const target = {
      repository: 'octo-labs/checkout-platform',
      pullRequestNumber: 184,
      baseSha: '18f1c0409afbe60d70c1122aa076fa71805bd02a',
      originalHeadSha: '73a4f27e591b702f6502e1868f09c52215e89c85',
    }
    const {attempt} = await createValidationAttempt(body, 'fixture.reviewstack', {target})
    await runValidationAttempt(attempt.id)

    const snapshots = await clearValidationAttemptsForPullRequest({
      repository: target.repository,
      pullRequestNumber: target.pullRequestNumber,
    })

    expect(snapshots).toHaveLength(1)
    expect((await readValidationAttempt(attempt.id))?.state).toBe('invalid')
    expect(await findLatestVerifiedAttemptForTarget(target)).toBeNull()
    expect(await readVerifiedWorkspace(attempt.id)).toBeNull()
    expect(await readFile(path.join(root, 'reviewstack', 'attempts', attempt.id, 'bundle.reviewstack')))
      .toEqual(body)

    await restoreClearedValidationAttempts(snapshots)
    expect((await findLatestVerifiedAttemptForTarget(target))?.id).toBe(attempt.id)
  })
})
