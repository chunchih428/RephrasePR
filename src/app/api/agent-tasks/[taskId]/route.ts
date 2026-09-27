import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {agentJson, agentProblem, requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {hydratePersistedAgentTask, persistAgentTaskProgress} from '@/server/reviewstack/database-persistence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  {params}: {params: Promise<{taskId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    const {taskId} = await params
    await hydratePersistedAgentTask(services.store, taskId)
    const result = await services.service.getTaskStatus(
      request.headers.get('authorization'),
      taskId,
    )
    const task = services.store.getTask(taskId)
    if (task) await persistAgentTaskProgress(task)
    return agentJson(result)
  } catch (error) {
    return agentProblem(error)
  }
}
