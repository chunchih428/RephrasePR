import {AgentTaskError} from '@/server/agent-tasks/errors'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {
  agentJson,
  agentProblem,
  requireAgentFixtureRuntime,
  requireJson,
  requireSameOrigin,
} from '@/server/agent-tasks/http'
import {persistIssuedAgentTask} from '@/server/reviewstack/database-persistence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(
  request: Request,
  {params}: {params: Promise<{roundId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    requireSameOrigin(request)
    requireJson(request)
    const value = await request.json() as Record<string, unknown>
    if (Object.keys(value).join(',') !== 'capability' || value.capability !== 'generate_stack') {
      throw new AgentTaskError('INVALID_REQUEST', 'The agent task request is invalid.')
    }
    const {roundId} = await params
    const idempotencyKey = request.headers.get('idempotency-key')
    const result = await services.service.createTask(
      request.headers.get('authorization'),
      roundId,
      idempotencyKey,
    )
    await persistIssuedAgentTask(result.task, idempotencyKey!)
    return agentJson(result.task.envelope, result.created ? 201 : 200, {
      'Review-Stack-Task-Token': result.taskToken,
      Location: `/api/agent-tasks/${result.task.envelope.taskId}`,
    })
  } catch (error) {
    return agentProblem(error)
  }
}
