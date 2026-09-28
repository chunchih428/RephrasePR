import {AgentTaskView, getFixtureAgentTask} from '@/components/agent-tasks'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {
  toAgentTaskViewModel,
  toUnavailableHostedTaskViewModel,
} from '@/server/agent-tasks/view-model'
import {notFound} from 'next/navigation'
import {reconcileHostedGeneration} from '@/server/hosted-agents/coordinator'

export default async function TaskPage({params}: {params: Promise<{taskId: string}>}) {
  const {taskId} = await params
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(taskId)) notFound()
  const hostedJob = await reconcileHostedGeneration(taskId)
  const record = getFixtureAgentTaskRuntime()?.store.getTask(taskId)
  return (
    <AgentTaskView
      task={record
        ? toAgentTaskViewModel(record, hostedJob ?? undefined)
        : hostedJob
          ? toUnavailableHostedTaskViewModel(hostedJob)
          : getFixtureAgentTask(taskId)}
    />
  )
}
