import type {AgentTaskViewModel} from '@/components/agent-tasks/types'
import type {AgentTaskRecord} from './types'

export function toAgentTaskViewModel(task: AgentTaskRecord): AgentTaskViewModel {
  const latestAttempt = task.attempts.at(-1)
  const validationState = latestAttempt?.state
  const failed = validationState === 'invalid'
  const succeeded = task.state === 'succeeded'
  const terminalWithoutResult = !latestAttempt && (task.state === 'expired' || task.state === 'revoked')

  return {
    id: task.envelope.taskId,
    capability: task.envelope.capability,
    state: task.state,
    repository: `${task.envelope.repository.owner}/${task.envelope.repository.name}`,
    pullRequestNumber: task.envelope.pullRequestNumber,
    baseSha: task.envelope.baseSha,
    originalHeadSha: task.envelope.originalHeadSha,
    protocolVersion: task.envelope.protocolVersion,
    createdAt: task.createdAt,
    expiresAt: task.envelope.expiresAt,
    cliCommand: `npm run reviewstack -- task pull ${task.envelope.taskId} --output task.json`,
    milestones: [
      {
        id: 'created',
        label: 'Task issued',
        description: 'The task is bound to this repository, pull request, Review Round, and exact SHA pair.',
        at: task.createdAt,
        elapsed: 'Created',
        state: 'complete',
      },
      {
        id: 'result',
        label: latestAttempt ? 'Result uploaded' : 'Waiting for an AI agent',
        description: latestAttempt
          ? 'A .reviewstack result was received and quarantined.'
          : terminalWithoutResult
            ? 'No result was accepted before this task stopped.'
            : 'Run this task with Codex, Gemini, or another compatible agent.',
        ...(latestAttempt ? {at: latestAttempt.submittedAt} : {}),
        elapsed: latestAttempt ? 'Received' : terminalWithoutResult ? 'Stopped' : 'Waiting for external activity',
        state: latestAttempt ? 'complete' : terminalWithoutResult ? 'failed' : 'current',
      },
      {
        id: 'validation',
        label: succeeded ? 'Stack verified' : failed ? 'Validation failed' : 'Server validation',
        description: succeeded
          ? 'The patch sequence reconstructed the exact original Head tree.'
          : failed
            ? 'The result remains non-reviewable and can be repaired and submitted again.'
            : 'Schema, archive safety, patch application, and final-tree identity are checked independently.',
        ...(latestAttempt?.completedAt ? {at: latestAttempt.completedAt} : {}),
        elapsed: succeeded ? 'Complete' : failed ? 'Repair required' : validationState ? 'In progress' : 'Not started',
        state: succeeded ? 'complete' : failed ? 'failed' : validationState ? 'current' : 'pending',
      },
    ],
    ...(latestAttempt?.diagnostic ? {
      diagnostic: {
        code: latestAttempt.diagnostic.code,
        message: latestAttempt.diagnostic.message,
        details: Object.entries(latestAttempt.diagnostic.details ?? {}).map(([label, value]) => ({
          label,
          value: String(value),
        })),
      },
    } : {}),
    ...(task.publishedStackRevisionId ? {
      revisionUrl: `/${task.envelope.repository.owner}/${task.envelope.repository.name}/pulls/${task.envelope.pullRequestNumber}/rounds/${task.envelope.originalHeadSha.slice(0, 7)}/stack/${task.publishedStackRevisionId}`,
    } : {}),
  }
}
