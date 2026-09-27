import {AgentTaskError} from '@/server/agent-tasks/errors'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {agentJson, agentProblem, requireAgentFixtureRuntime} from '@/server/agent-tasks/http'
import {REVIEWSTACK_LIMITS} from '@/server/reviewstack/contract'
import {readLimitedBody} from '@/server/github/http'
import {hydratePersistedAgentTask, persistAgentTaskProgress} from '@/server/reviewstack/database-persistence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(
  request: Request,
  {params}: {params: Promise<{taskId: string}>},
) {
  try {
    const services = requireAgentFixtureRuntime(getFixtureAgentTaskRuntime())
    const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim()
    if (!['application/zip', 'application/vnd.reviewstack+zip'].includes(contentType ?? '')) {
      throw new AgentTaskError('INVALID_REQUEST', 'Upload one .reviewstack result bundle.')
    }
    let originalName: string
    try {
      originalName = decodeURIComponent(
        request.headers.get('x-reviewstack-filename') ?? 'result.reviewstack',
      )
    } catch {
      throw new AgentTaskError('INVALID_REQUEST', 'The result filename is invalid.')
    }
    const body = await readLimitedBody(request, REVIEWSTACK_LIMITS.compressedBytes)
    const {taskId} = await params
    await hydratePersistedAgentTask(services.store, taskId)
    const result = await services.service.submitResult({
      authorizationHeader: request.headers.get('authorization'),
      taskId,
      idempotencyKey: request.headers.get('idempotency-key'),
      originalName,
      body,
    })
    const task = services.store.getTask(taskId)
    if (task) await persistAgentTaskProgress(task)
    const {created, ...attempt} = result
    return agentJson(attempt, created ? 202 : 200)
  } catch (error) {
    return agentProblem(error)
  }
}
