import {AgentTaskView, getFixtureAgentTask} from '@/components/agent-tasks'
import {notFound} from 'next/navigation'

export default async function TaskPage({params}: {params: Promise<{taskId: string}>}) {
  const {taskId} = await params
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(taskId)) notFound()
  return <AgentTaskView task={getFixtureAgentTask(taskId)} />
}
