import {describe, expect, it} from 'vitest'

import {FixtureGitHubIdentityAdapter, FixtureRepositoryAuthorizationAdapter} from '@/server/auth/fixture-auth'
import {RepositoryAuthorizationService} from '@/server/auth/repository-authorization'
import {ReviewRoutingError} from './errors'
import {InMemoryReviewRoutingStore} from './in-memory-store'
import {ReviewRoutingService} from './service'
import type {ReviewRoutingTarget} from './types'

const now = () => new Date('2026-09-23T01:00:00.000Z')
const repository = Object.freeze({
  githubRepositoryId: '424243',
  installationId: '9001',
  owner: 'octo-labs',
  name: 'checkout-platform',
  visibility: 'private' as const,
})
const target: ReviewRoutingTarget = Object.freeze({
  repository,
  pullRequestNumber: 184,
  reviewRoundId: 'round-cccccccccccc',
  baseSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  originalHeadSha: 'cccccccccccccccccccccccccccccccccccccccc',
  isCurrentRound: true,
  stackRevisionId: 'stack-r4',
  stackIsActive: true,
  stackIsVerified: true,
  reframedCommitId: 'commit-lifecycle',
  originalLevel: 'high',
})

function createHarness(options: {
  canSeniorReview?: boolean
  access?: 'allowed' | 'denied' | 'unknown'
  target?: ReviewRoutingTarget
} = {}) {
  const identity = new FixtureGitHubIdentityAdapter([
    {
      token: 'fixture-review-token',
      identity: {provider: 'github', providerUserId: '1001', login: 'fixture-reviewer'},
    },
  ])
  const repositoryAuthorization = new FixtureRepositoryAuthorizationAdapter(
    [{providerUserId: '1001', repository, status: options.access ?? 'allowed'}],
    now,
  )
  const authorization = new RepositoryAuthorizationService(
    identity,
    repositoryAuthorization,
    now,
  )
  const store = new InMemoryReviewRoutingStore(now)
  const resolvedTarget = options.target === undefined ? target : options.target
  const service = new ReviewRoutingService(
    authorization,
    {async findCommit() { return resolvedTarget }},
    {async canSeniorReview() { return options.canSeniorReview ?? true }},
    store,
  )
  return {service, store}
}

function command(overrides: Partial<Parameters<ReviewRoutingService['appendHumanReview']>[0]> = {}) {
  return {
    authorizationHeader: 'Bearer fixture-review-token',
    reframedCommitId: target.reframedCommitId,
    target: {
      repository: target.repository,
      pullRequestNumber: target.pullRequestNumber,
      reviewRoundId: target.reviewRoundId,
      baseSha: target.baseSha,
      originalHeadSha: target.originalHeadSha,
      stackRevisionId: target.stackRevisionId,
      reframedCommitId: target.reframedCommitId,
    },
    action: 'approve' as const,
    expectedVersion: 0,
    idempotencyKey: 'review-command-0001',
    ...overrides,
  }
}

describe('ReviewRoutingService', () => {
  it('atomically appends an attributable Senior decision, derived state, audit, and outbox event', async () => {
    const {service, store} = createHarness()

    const outcome = await service.appendHumanReview(command())

    expect(outcome.created).toBe(true)
    expect(outcome.record).toMatchObject({
      actorId: '1001',
      reframedCommitId: 'commit-lifecycle',
      state: 'approved',
      version: 1,
    })
    expect(store.events()).toHaveLength(1)
    expect(store.audits()).toEqual([
      expect.objectContaining({
        actorId: '1001',
        action: 'human_review.approve',
        repository: 'octo-labs/checkout-platform',
        resultingState: 'approved',
      }),
    ])
    expect(store.outbox()).toHaveLength(1)
    expect(JSON.stringify(store.audits())).not.toContain('reason')
  })

  it('replays the same idempotent request without duplicating side effects', async () => {
    const {service, store} = createHarness()

    const first = await service.appendHumanReview(command())
    const replay = await service.appendHumanReview(command())

    expect(first.created).toBe(true)
    expect(replay.created).toBe(false)
    expect(replay.event.id).toBe(first.event.id)
    expect(store.events()).toHaveLength(1)
    expect(store.audits()).toHaveLength(1)
    expect(store.outbox()).toHaveLength(1)
  })

  it('rejects a changed payload that reuses an idempotency key', async () => {
    const {service} = createHarness()
    await service.appendHumanReview(command())

    await expect(service.appendHumanReview(command({
      action: 'changes_requested',
      reason: 'The cancellation race still needs evidence.',
    }))).rejects.toMatchObject({code: 'IDEMPOTENCY_CONFLICT'})
  })

  it('rejects stale optimistic versions without creating side effects', async () => {
    const {service, store} = createHarness()
    await service.appendHumanReview(command())

    await expect(service.appendHumanReview(command({
      action: 'reopen',
      idempotencyKey: 'review-command-0002',
    }))).rejects.toMatchObject({code: 'REVIEW_CONFLICT'})
    expect(store.events()).toHaveLength(1)
    expect(store.audits()).toHaveLength(1)
  })

  it('fails closed when the actor is not an assigned Senior', async () => {
    const {service, store} = createHarness({canSeniorReview: false})

    await expect(service.appendHumanReview(command())).rejects.toMatchObject({
      code: 'SENIOR_REVIEW_REQUIRED',
    })
    expect(store.events()).toHaveLength(0)
  })

  it('fails closed when current repository access cannot be established', async () => {
    const {service, store} = createHarness({access: 'unknown'})

    await expect(service.appendHumanReview(command())).rejects.toMatchObject({
      code: 'REPOSITORY_ACCESS_DENIED',
    })
    expect(store.events()).toHaveLength(0)
    expect(store.audits()).toHaveLength(0)
  })

  it('rejects a client target that does not match the server-resolved chain', async () => {
    const {service, store} = createHarness()

    await expect(service.appendHumanReview(command({
      target: {...command().target, stackRevisionId: 'another-stack'},
    }))).rejects.toMatchObject({code: 'REVIEW_TARGET_NOT_FOUND'})
    expect(store.events()).toHaveLength(0)
  })

  it('allows low-level human approval without treating it as an Agent Check', async () => {
    const {service} = createHarness({target: {...target, originalLevel: 'low'}})

    await expect(service.appendHumanReview(command())).resolves.toMatchObject({
      record: {state: 'approved'},
    })
  })

  it('requires exact Head SHA acknowledgement for a historical round', async () => {
    const historical = {...target, isCurrentRound: false}
    const {service} = createHarness({target: historical})

    await expect(service.appendHumanReview(command())).rejects.toMatchObject({
      code: 'HISTORICAL_SHA_ACKNOWLEDGEMENT_REQUIRED',
    })
    await expect(service.appendHumanReview(command({
      acknowledgedHeadSha: historical.originalHeadSha,
    }))).resolves.toMatchObject({record: {state: 'approved'}})
  })

  it('requires a safe reason only for changes requested', async () => {
    const {service} = createHarness()

    await expect(service.appendHumanReview(command({action: 'changes_requested'}))).rejects.toBeInstanceOf(ReviewRoutingError)
    await expect(service.appendHumanReview(command({reason: 'unexpected'}))).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
    })
  })
})
