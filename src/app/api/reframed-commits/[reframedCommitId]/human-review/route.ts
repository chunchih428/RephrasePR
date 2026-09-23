import {ReviewRoutingError} from '@/server/review-routing/errors'
import {getFixtureReviewRoutingRuntime} from '@/server/review-routing/fixture-runtime'
import {
  requireJson,
  requireReviewRuntime,
  requireSameOrigin,
  reviewJson,
  reviewProblem,
} from '@/server/review-routing/http'
import type {HumanReviewAction, ReviewRoutingTargetClaim} from '@/server/review-routing/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/
const repositoryPartPattern = /^[A-Za-z0-9_.-]{1,100}$/
const shaPattern = /^[a-f0-9]{40}$/

function parseIfMatch(value: string | null) {
  const match = /^W\/"([0-9]+)"$/.exec(value ?? '')
  if (!match) throw new ReviewRoutingError('INVALID_REQUEST', 'A valid If-Match header is required.')
  const version = Number(match[1])
  if (!Number.isSafeInteger(version)) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'A valid If-Match header is required.')
  }
  return version
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  const actual = Object.keys(value).sort()
  return actual.join(',') === [...allowed].sort().join(',')
}

function parseTarget(value: unknown): ReviewRoutingTargetClaim {
  if (!isObject(value) || !exactKeys(value, [
    'repository',
    'pullRequestNumber',
    'reviewRoundId',
    'baseSha',
    'originalHeadSha',
    'stackRevisionId',
    'reframedCommitId',
  ])) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The exact review target is invalid.')
  }
  if (
    !isObject(value.repository) ||
    !exactKeys(value.repository, ['owner', 'name']) ||
    typeof value.repository.owner !== 'string' ||
    !repositoryPartPattern.test(value.repository.owner) ||
    typeof value.repository.name !== 'string' ||
    !repositoryPartPattern.test(value.repository.name) ||
    typeof value.pullRequestNumber !== 'number' ||
    !Number.isSafeInteger(value.pullRequestNumber) ||
    value.pullRequestNumber < 1 ||
    typeof value.reviewRoundId !== 'string' ||
    !idPattern.test(value.reviewRoundId) ||
    typeof value.baseSha !== 'string' ||
    !shaPattern.test(value.baseSha) ||
    typeof value.originalHeadSha !== 'string' ||
    !shaPattern.test(value.originalHeadSha) ||
    typeof value.stackRevisionId !== 'string' ||
    !idPattern.test(value.stackRevisionId) ||
    typeof value.reframedCommitId !== 'string' ||
    !idPattern.test(value.reframedCommitId)
  ) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The exact review target is invalid.')
  }
  return value as unknown as ReviewRoutingTargetClaim
}

function parseAcknowledgedHeadSha(value: unknown, target: ReviewRoutingTargetClaim) {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !shaPattern.test(value) || value !== target.originalHeadSha) {
    throw new ReviewRoutingError(
      'INVALID_REQUEST',
      'The acknowledged Head SHA must match the exact review target.',
    )
  }
  return target.originalHeadSha
}

function parseBody(value: unknown) {
  if (!isObject(value)) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The human review request is invalid.')
  }
  const allowedKeys = new Set([
    'action',
    'acknowledgedHeadSha',
    'expectedVersion',
    'reason',
    'target',
  ])
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The human review request is invalid.')
  }
  if (
    typeof value.action !== 'string' ||
    !['start', 'approve', 'changes_requested', 'reopen'].includes(value.action) ||
    typeof value.expectedVersion !== 'number' ||
    !Number.isSafeInteger(value.expectedVersion) ||
    value.expectedVersion < 0 ||
    (value.reason !== undefined && typeof value.reason !== 'string')
  ) {
    throw new ReviewRoutingError('INVALID_REQUEST', 'The human review request is invalid.')
  }
  const target = parseTarget(value.target)
  return {
    action: value.action as HumanReviewAction,
    expectedVersion: value.expectedVersion,
    target,
    ...(value.reason !== undefined ? {reason: value.reason} : {}),
    acknowledgedHeadSha: parseAcknowledgedHeadSha(
      value.acknowledgedHeadSha,
      target,
    ),
  }
}

export async function POST(
  request: Request,
  {params}: {params: Promise<{reframedCommitId: string}>},
) {
  try {
    const services = requireReviewRuntime(getFixtureReviewRoutingRuntime())
    requireSameOrigin(request)
    requireJson(request)
    let value: unknown
    try {
      value = await request.json()
    } catch {
      throw new ReviewRoutingError('INVALID_REQUEST', 'The request body must be valid JSON.')
    }
    const body = parseBody(value)
    const headerVersion = parseIfMatch(request.headers.get('if-match'))
    if (headerVersion !== body.expectedVersion) {
      return reviewJson(
        {
          error: {
            code: 'REVIEW_CONFLICT',
            message: 'If-Match and expectedVersion must identify the same review version.',
          },
        },
        412,
        {'Content-Type': 'application/problem+json; charset=utf-8'},
      )
    }
    const {reframedCommitId} = await params
    const outcome = await services.service.appendHumanReview({
      authorizationHeader: request.headers.get('authorization'),
      reframedCommitId,
      target: body.target,
      action: body.action,
      expectedVersion: body.expectedVersion,
      ...(body.reason !== undefined ? {reason: body.reason} : {}),
      ...(body.acknowledgedHeadSha !== undefined
        ? {acknowledgedHeadSha: body.acknowledgedHeadSha}
        : {}),
      idempotencyKey: request.headers.get('idempotency-key'),
    })
    const {event, record} = outcome
    const target = body.target
    return reviewJson(
      {
        event: {
          id: event.id,
          target,
          actorId: event.actorId,
          action: event.action,
          ...(event.reason ? {reason: event.reason} : {}),
          createdAt: event.createdAt,
        },
        state: {
          target,
          actorId: record.actorId,
          status: record.state,
          version: record.version,
          updatedAt: record.updatedAt,
        },
      },
      outcome.created ? 201 : 200,
      {ETag: `W/"${record.version}"`},
    )
  } catch (error) {
    return reviewProblem(error)
  }
}
