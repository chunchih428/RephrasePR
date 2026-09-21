import {GitHubBoundaryError} from '../errors'
import type {
  WebhookDeliveryInput,
  WebhookDeliveryPersistencePort,
  WebhookDeliveryRecord,
} from '../ports'

interface MutableDelivery extends WebhookDeliveryInput {
  state: WebhookDeliveryRecord['state']
  attempts: number
  reviewRoundId?: string
  processedAt?: string
  failureCode?: string
}

export class InMemoryWebhookDeliveryStore implements WebhookDeliveryPersistencePort {
  private readonly deliveries = new Map<string, MutableDelivery>()

  async createIfAbsent(input: WebhookDeliveryInput) {
    const existing = this.deliveries.get(input.deliveryId)
    if (existing) {
      if (existing.payloadSha256 !== input.payloadSha256) {
        throw new GitHubBoundaryError(
          'WEBHOOK_DELIVERY_CONFLICT',
          'The delivery ID was already used for a different payload.',
        )
      }
      return {delivery: cloneDelivery(existing), created: false}
    }

    const delivery: MutableDelivery = {
      ...cloneInput(input),
      state: 'pending',
      attempts: 0,
    }
    this.deliveries.set(input.deliveryId, delivery)
    return {delivery: cloneDelivery(delivery), created: true}
  }

  async claim(deliveryId: string) {
    const delivery = this.deliveries.get(deliveryId)
    if (!delivery || delivery.state === 'processing' || delivery.state === 'completed' || delivery.state === 'ignored') {
      return null
    }
    delivery.state = 'processing'
    delivery.attempts += 1
    delivery.failureCode = undefined
    return cloneDelivery(delivery)
  }

  async complete(deliveryId: string, reviewRoundId: string, processedAt: string) {
    const delivery = this.requireProcessing(deliveryId)
    delivery.state = 'completed'
    delivery.reviewRoundId = reviewRoundId
    delivery.processedAt = processedAt
  }

  async ignore(deliveryId: string, processedAt: string) {
    const delivery = this.requireDelivery(deliveryId)
    delivery.state = 'ignored'
    delivery.processedAt = processedAt
  }

  async fail(deliveryId: string, failureCode: string, processedAt: string) {
    const delivery = this.requireProcessing(deliveryId)
    delivery.state = 'failed'
    delivery.failureCode = failureCode
    delivery.processedAt = processedAt
  }

  async get(deliveryId: string) {
    const delivery = this.deliveries.get(deliveryId)
    return delivery ? cloneDelivery(delivery) : null
  }

  private requireDelivery(deliveryId: string) {
    const delivery = this.deliveries.get(deliveryId)
    if (!delivery) throw new GitHubBoundaryError('WEBHOOK_NOT_FOUND', 'Webhook delivery was not found.')
    return delivery
  }

  private requireProcessing(deliveryId: string) {
    const delivery = this.requireDelivery(deliveryId)
    if (delivery.state !== 'processing') {
      throw new Error('Webhook delivery does not hold a processing claim.')
    }
    return delivery
  }
}

function cloneInput(input: WebhookDeliveryInput): WebhookDeliveryInput {
  return {
    ...input,
    syncTarget: input.syncTarget
      ? {
          repository: Object.freeze({...input.syncTarget.repository}),
          pullRequestNumber: input.syncTarget.pullRequestNumber,
        }
      : undefined,
  }
}

function cloneDelivery(delivery: MutableDelivery): WebhookDeliveryRecord {
  return Object.freeze({...cloneInput(delivery), state: delivery.state, attempts: delivery.attempts})
}

