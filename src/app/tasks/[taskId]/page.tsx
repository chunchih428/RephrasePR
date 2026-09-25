import {AgentTaskView, getFixtureAgentTask} from '@/components/agent-tasks'
import {getFixtureAgentTaskRuntime} from '@/server/agent-tasks/fixture-runtime'
import {toAgentTaskViewModel} from '@/server/agent-tasks/view-model'
import {notFound} from 'next/navigation'

export default async function TaskPage({params}: {params: Promise<{taskId: string}>}) {
  const {taskId} = await params
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(taskId)) notFound()
  const record = getFixtureAgentTaskRuntime()?.store.getTask(taskId)
  return <AgentTaskView task={record ? toAgentTaskViewModel(record) : getFixtureAgentTask(taskId)} />
}
