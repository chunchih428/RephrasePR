import {AgentTaskError} from '@/server/agent-tasks/errors'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {
  agentJson,
  agentProblem,
  requireAgentFixtureRuntime,
  requireJson,
  requireSameOrigin,
} from '@/server/agent-tasks/http'
import {
  hydratePersistedReviewRound,
  persistActiveStackSelection,
} from '@/server/reviewstack/database-persistence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function parseIfMatch(value: string | null) {
  const match = /^W\/"([0-9]+)"$/.exec(value ?? '')
  if (!match) throw new AgentTaskError('INVALID_REQUEST', 'A valid If-Match header is required.')
  const version = Number(match[1])
  if (!Number.isSafeInteger(version)) {
    throw new AgentTaskError('INVALID_REQUEST', 'A valid If-Match header is required.')
  }
  return version
}

export async function POST(
  request: Request,
  {params}: {params: Promise<{roundId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    requireSameOrigin(request)
    requireJson(request)
    const value = await request.json() as Record<string, unknown>
    if (
      Object.keys(value).sort().join(',') !== 'expectedVersion,stackRevisionId' ||
      typeof value.stackRevisionId !== 'string' ||
      typeof value.expectedVersion !== 'number' ||
      !Number.isSafeInteger(value.expectedVersion) ||
      value.expectedVersion < 0
    ) {
      throw new AgentTaskError('INVALID_REQUEST', 'The activation request is invalid.')
    }
    if (parseIfMatch(request.headers.get('if-match')) !== value.expectedVersion) {
      return agentJson(
        {
          error: {
            code: 'ACTIVATION_CONFLICT',
            message: 'If-Match and expectedVersion must identify the same Active Stack version.',
          },
        },
        412,
        {'Content-Type': 'application/problem+json; charset=utf-8'},
      )
    }
    const {roundId} = await params
    await hydratePersistedReviewRound(services.store, roundId)
    const idempotencyKey = request.headers.get('idempotency-key')
    const activated = await services.service.activateStack({
      authorizationHeader: request.headers.get('authorization'),
      stackRevisionId: value.stackRevisionId,
      reviewRoundId: roundId,
      expectedActiveVersion: value.expectedVersion,
      idempotencyKey,
    })
    await persistActiveStackSelection({
      reviewRoundId: activated.reviewRoundId,
      stackRevisionId: activated.stackRevisionId,
      version: activated.version,
      selectedBy: activated.selectedBy,
      selectedAt: activated.selectedAt,
    }, idempotencyKey!)
    const response = {
      reviewRoundId: activated.reviewRoundId,
      stackRevisionId: activated.stackRevisionId,
      version: activated.version,
      selectedAt: activated.selectedAt,
    }
    return agentJson(response, 200, {ETag: `W/"${response.version}"`})
  } catch (error) {
    return agentProblem(error)
  }
}
