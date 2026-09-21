import {createHmac} from 'node:crypto'

import {describe, expect, it} from 'vitest'

import {FixtureGitHubReadAdapter} from './fixture/fixture-github-reader'
import {fixturePullRequest, fixtureRepository} from './fixture/fixture-data'
import {InMemoryReviewRoundStore} from './fixture/in-memory-review-round-store'
import {InMemoryWebhookDeliveryStore} from './fixture/in-memory-webhook-delivery-store'
import {GitHubWebhookIngestionService} from './webhook-ingestion-service'
import {verifyGitHubWebhookSignature} from './webhook-signature'
import {GitHubWebhookSyncService} from './webhook-sync-service'

const secret = 'test-webhook-secret-long-enough'
const now = () => new Date('2026-09-21T06:00:00.000Z')

function eventBody(action = 'synchronize', repositoryId: string = fixtureRepository.githubRepositoryId) {
  return Buffer.from(
    JSON.stringify({
      action,
      installation: {id: fixtureRepository.installationId},
      repository: {
        id: repositoryId,
        full_name: `${fixtureRepository.owner}/${fixtureRepository.name}`,
        visibility: fixtureRepository.visibility,
      },
      pull_request: {
        number: fixturePullRequest.number,
        base: {sha: fixturePullRequest.base.sha},
        head: {sha: fixturePullRequest.head.sha},
      },
    }),
  )
}

function verified(body: Buffer) {
  const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
  return verifyGitHubWebhookSignature(body, signature, [secret])
}

function build(snapshots = [fixturePullRequest]) {
  const deliveries = new InMemoryWebhookDeliveryStore()
  const rounds = new InMemoryReviewRoundStore(now)
  const github = new FixtureGitHubReadAdapter([
    {repository: fixtureRepository, number: fixturePullRequest.number, snapshots},
  ])
  return {
    deliveries,
    rounds,
    ingestion: new GitHubWebhookIngestionService(deliveries, now),
    sync: new GitHubWebhookSyncService(deliveries, github, rounds, now),
  }
}

describe('GitHub webhook ingestion and synchronization', () => {
  it('persists an authenticated delivery before acknowledging it and treats replay as duplicate', async () => {
    const services = build()
    const body = eventBody()
    const headers = {deliveryId: 'delivery-1', eventName: 'pull_request'}

    const first = await services.ingestion.ingest(verified(body), headers)
    const replay = await services.ingestion.ingest(verified(body), headers)

    expect(first.created).toBe(true)
    expect(replay.created).toBe(false)
    await expect(services.deliveries.get('delivery-1')).resolves.toMatchObject({state: 'pending'})
  })

  it('rejects delivery-ID reuse with a different signed payload', async () => {
    const services = build()
    const headers = {deliveryId: 'delivery-collision', eventName: 'pull_request'}

    await services.ingestion.ingest(verified(eventBody('opened')), headers)
    await expect(
      services.ingestion.ingest(verified(eventBody('reopened')), headers),
    ).rejects.toMatchObject({code: 'WEBHOOK_DELIVERY_CONFLICT'})
  })

  it('rejects signed malformed JSON without persisting a delivery', async () => {
    const services = build()
    const malformed = Buffer.from('{not-json')

    await expect(
      services.ingestion.ingest(verified(malformed), {
        deliveryId: 'malformed-delivery',
        eventName: 'pull_request',
      }),
    ).rejects.toMatchObject({code: 'WEBHOOK_EVENT_INVALID'})
    await expect(services.deliveries.get('malformed-delivery')).resolves.toBeNull()
  })

  it('allows one processor for a replayed delivery and creates one round', async () => {
    const services = build()
    await services.ingestion.ingest(verified(eventBody()), {
      deliveryId: 'delivery-2',
      eventName: 'pull_request',
    })

    const results = await Promise.all([
      services.sync.process('delivery-2'),
      services.sync.process('delivery-2'),
      services.sync.process('delivery-2'),
    ])

    expect(results.filter((result) => result.processed)).toHaveLength(1)
    const delivery = await services.deliveries.get('delivery-2')
    expect(delivery).toMatchObject({state: 'completed', attempts: 1})
    const completed = results.find((result) => result.processed)
    if (!completed?.processed) throw new Error('Expected one completed delivery.')
    await expect(services.rounds.listReviewRounds(completed.result.pullRequest.id)).resolves.toHaveLength(1)
  })

  it('deduplicates concurrent deliveries that resolve to the same exact ref tuple', async () => {
    const services = build()
    for (const deliveryId of ['delivery-3', 'delivery-4']) {
      await services.ingestion.ingest(verified(eventBody()), {
        deliveryId,
        eventName: 'pull_request',
      })
    }

    const results = await Promise.all([
      services.sync.process('delivery-3'),
      services.sync.process('delivery-4'),
    ])
    const created = results.flatMap((result) =>
      result.processed ? [result.result.roundCreated] : [],
    )

    expect(created.filter(Boolean)).toHaveLength(1)
    const processed = results.find((result) => result.processed)
    if (!processed?.processed) throw new Error('Expected a processed delivery.')
    await expect(services.rounds.listReviewRounds(processed.result.pullRequest.id)).resolves.toHaveLength(1)
  })

  it('fails closed when a signed payload names a repository outside the installation', async () => {
    const services = build()
    await services.ingestion.ingest(verified(eventBody('synchronize', '999999')), {
      deliveryId: 'installation-mismatch',
      eventName: 'pull_request',
    })

    await expect(services.sync.process('installation-mismatch')).rejects.toMatchObject({
      code: 'REPOSITORY_ACCESS_DENIED',
    })
    await expect(services.deliveries.get('installation-mismatch')).resolves.toMatchObject({
      state: 'failed',
      failureCode: 'REPOSITORY_ACCESS_DENIED',
    })
  })

  it('binds each synchronization to one snapshot when the head changes between deliveries', async () => {
    const newer = {
      ...fixturePullRequest,
      head: {...fixturePullRequest.head, sha: '4444444444444444444444444444444444444444'},
      updatedAt: '2026-09-21T06:30:00.000Z',
    }
    const services = build([fixturePullRequest, newer])
    for (const deliveryId of ['delivery-old', 'delivery-new']) {
      await services.ingestion.ingest(verified(eventBody()), {
        deliveryId,
        eventName: 'pull_request',
      })
    }

    const oldResult = await services.sync.process('delivery-old')
    if (!oldResult.processed) throw new Error('Expected old delivery to process.')
    const oldBytes = JSON.stringify(oldResult.result.reviewRound)
    const newResult = await services.sync.process('delivery-new')
    if (!newResult.processed) throw new Error('Expected new delivery to process.')

    const stored = await services.rounds.listReviewRounds(oldResult.result.pullRequest.id)
    expect(stored).toHaveLength(2)
    expect(JSON.stringify(stored[0])).toBe(oldBytes)
    expect(stored[1].originalHeadSha).toBe(newer.head.sha)
  })
})
