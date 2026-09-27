import {AgentTaskError} from '@/server/agent-tasks/errors'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {agentJson, agentProblem, requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {hydratePersistedReviewRound} from '@/server/reviewstack/database-persistence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  {params}: {params: Promise<{roundId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    const {roundId} = await params
    await hydratePersistedReviewRound(services.store, roundId)
    const search = new URL(request.url).searchParams
    const rawLimit = search.get('limit')
    const limit = rawLimit === null ? 25 : Number(rawLimit)
    if (!Number.isInteger(limit)) {
      throw new AgentTaskError('INVALID_REQUEST', 'The revision page size is invalid.')
    }
    return agentJson(
      await services.service.listStackRevisions(
        request.headers.get('authorization'),
        roundId,
        search.get('cursor'),
        limit,
      ),
    )
  } catch (error) {
    return agentProblem(error)
  }
}
