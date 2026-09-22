import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {agentJson, agentProblem, requireAgentFixtureRuntime} from '@/server/agent-tasks/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  {params}: {params: Promise<{taskId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    const {taskId} = await params
    const result = await services.service.getTaskStatus(
      request.headers.get('authorization'),
      taskId,
    )
    return agentJson(result)
  } catch (error) {
    return agentProblem(error)
  }
}
