import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {afterEach, describe, expect, it, vi} from 'vitest'
import identity from '../../../fixtures/repository.json'
import {getPullRequestOverviewData} from '@/fixtures/github'
import {createValidationAttempt} from '@/server/reviewstack/attempt-store'
import {runValidationAttempt} from '@/server/reviewstack/validation-service'
import {loadPullRequestOverviewData} from './overview-data'

const roots: string[] = []
afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(roots.splice(0).map((root) => rm(root, {recursive: true, force: true})))
})

describe('verified fixture route identity', () => {
  it('makes the uploaded bundle Head available to the shared layout without mutating illustrative fixtures', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'review-stack-fixture-overview-'))
    roots.push(root)
    vi.stubEnv('REVIEW_STACK_DATA_ROOT', root)
    vi.stubEnv('REVIEW_STACK_GITHUB_MODE', 'disabled')
    const original = structuredClone(getPullRequestOverviewData('octo-labs', 'checkout-platform', 184))
    expect(await loadPullRequestOverviewData('octo-labs', 'checkout-platform', '184')).toEqual(original)
    const {attempt} = await createValidationAttempt(await readFile('fixtures/valid.reviewstack'), 'fixture.reviewstack')
    expect(await loadPullRequestOverviewData('octo-labs', 'checkout-platform', '184')).toEqual(original)
    await runValidationAttempt(attempt.id)
    const data = await loadPullRequestOverviewData('octo-labs', 'checkout-platform', '184')
    expect(data?.rounds[0]).toMatchObject({headSha: identity.headSha.slice(0, 7),
      baseSha: identity.baseSha.slice(0, 7), activeStackId: attempt.id, activeStackStatus: 'draft'})
    expect(data?.currentHeadSha).toBe(identity.headSha)
    expect(getPullRequestOverviewData('octo-labs', 'checkout-platform', 184)).toEqual(original)
  }, 15_000)
})
