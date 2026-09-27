import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {agentJson, agentProblem, requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {createTaskBundle} from '@/server/agent-tasks/task-bundle'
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
    const task = await services.service.pullTask(request.headers.get('authorization'), taskId)
    const record = services.store.getTask(taskId)
    if (record) await persistAgentTaskProgress(record)
    if (request.headers.get('accept')?.split(',').some((value) => value.trim() === 'application/zip')) {
      const body = await createTaskBundle(task)
      return new Response(new Uint8Array(body), {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'Content-Disposition': `attachment; filename="${task.taskId}.zip"`,
          'Content-Type': 'application/zip',
          'Cross-Origin-Resource-Policy': 'same-origin',
          'Referrer-Policy': 'no-referrer',
          Vary: 'Authorization, Accept',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }
    return agentJson(task)
  } catch (error) {
    return agentProblem(error)
  }
}
