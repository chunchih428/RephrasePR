import {GitHubBoundaryError} from './errors'
import type {WebhookDeliveryPersistencePort, WebhookDeliveryInput} from './ports'
import {
  assertGitObjectId,
  assertPullRequestNumber,
  assertRepositoryLocator,
  type InstallationRepositoryLocator,
} from './types'
import type {VerifiedWebhookBody} from './webhook-signature'

const allowedActions = new Set(['opened', 'reopened', 'synchronize'])

export interface WebhookHeaders {
  readonly deliveryId: string | null
  readonly eventName: string | null
}

export class GitHubWebhookIngestionService {
  constructor(
    private readonly deliveries: WebhookDeliveryPersistencePort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async ingest(verified: VerifiedWebhookBody, headers: WebhookHeaders) {
    const deliveryId = headers.deliveryId ?? ''
    const eventName = headers.eventName ?? ''
    if (!/^[A-Za-z0-9-]{1,128}$/.test(deliveryId) || !/^[a-z_]{1,64}$/.test(eventName)) {
      throw new GitHubBoundaryError(
        'WEBHOOK_DELIVERY_INVALID',
        'Required GitHub delivery headers are missing or invalid.',
      )
    }

    const base: WebhookDeliveryInput = {
      deliveryId,
      eventName,
      payloadSha256: verified.payloadSha256,
      receivedAt: this.now().toISOString(),
    }
    if (eventName !== 'pull_request') {
      const result = await this.deliveries.createIfAbsent(base)
      if (result.created) await this.deliveries.ignore(deliveryId, this.now().toISOString())
      return {...result, ignored: true as const}
    }

    const event = parsePullRequestEvent(verified)
    if (!allowedActions.has(event.action)) {
      const result = await this.deliveries.createIfAbsent({...base, action: event.action})
      if (result.created) await this.deliveries.ignore(deliveryId, this.now().toISOString())
      return {...result, ignored: true as const}
    }

    const result = await this.deliveries.createIfAbsent({
      ...base,
      action: event.action,
      syncTarget: {
        repository: event.repository,
        pullRequestNumber: event.pullRequestNumber,
      },
    })
    return {...result, ignored: false as const}
  }
}

interface MinimalPullRequestEvent {
  action: string
  repository: InstallationRepositoryLocator
  pullRequestNumber: number
}

function parsePullRequestEvent(verified: VerifiedWebhookBody): MinimalPullRequestEvent {
  let value: unknown
  try {
    value = JSON.parse(verified.body.toString('utf8'))
  } catch {
    throw new GitHubBoundaryError('WEBHOOK_EVENT_INVALID', 'The webhook payload is not valid JSON.')
  }
  if (!isRecord(value)) invalidEvent()

  const action = readString(value.action, 40)
  const installation = readRecord(value.installation)
  const repository = readRecord(value.repository)
  const pullRequest = readRecord(value.pull_request)
  const installationId = readIntegerId(installation.id)
  const githubRepositoryId = readIntegerId(repository.id)
  const fullName = readString(repository.full_name, 200)
  const pullRequestNumber = Number(pullRequest.number)
  const [owner, name, ...extra] = fullName.split('/')

  try {
    if (extra.length) invalidEvent()
    assertRepositoryLocator({owner, name})
    assertPullRequestNumber(pullRequestNumber)
    const base = readRecord(pullRequest.base)
    const head = readRecord(pullRequest.head)
    assertGitObjectId(readString(base.sha, 64))
    assertGitObjectId(readString(head.sha, 64))
  } catch {
    invalidEvent()
  }

  return {
    action,
    repository: {
      owner,
      name,
      installationId,
      githubRepositoryId,
    },
    pullRequestNumber,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) invalidEvent()
  return value
}

function readString(value: unknown, maxLength: number) {
  if (typeof value !== 'string' || value.length < 1 || value.length > maxLength) invalidEvent()
  return value
}

function readIntegerId(value: unknown) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 1) invalidEvent()
    return String(value)
  }
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) invalidEvent()
  return value
}

function invalidEvent(): never {
  throw new GitHubBoundaryError(
    'WEBHOOK_EVENT_INVALID',
    'The pull request webhook payload is invalid.',
  )
}
