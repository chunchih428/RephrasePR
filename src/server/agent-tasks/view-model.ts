import type {AgentTaskViewModel} from '@/components/agent-tasks/types'
import type {AgentTaskRecord} from './types'
import type {HostedGenerationJob} from '@/server/hosted-agents/types'

const hostedStageCopy: Record<HostedGenerationJob['stage'], {label: string; description: string}> = {
  queued: {label: 'Gemini queued', description: 'The isolated hosted-generation worker is waiting to start.'},
  'preparing-source': {label: 'Preparing exact source', description: 'The worker is loading the immutable Base and Head Git objects.'},
  planning: {label: 'Gemini planning', description: 'Gemini is classifying verified change segments into ordered Rephrased Commits.'},
  packaging: {label: 'Building patches', description: 'The worker is producing deterministic sequential patches from the approved segment plan.'},
  reviewing: {label: 'AI reviewing commits', description: 'A separate AI review checks low- and medium-risk patches. Passing evidence is not human approval.'},
  ready: {label: 'Result prepared', description: 'The generated bundle is ready to enter independent quarantine validation.'},
  submitted: {label: 'Result submitted', description: 'The generated bundle entered the same independent validation path as an upload.'},
  failed: {label: 'Hosted generation failed', description: 'No Review Stack was published. The local-agent workflow remains available.'},
}

export function toAgentTaskViewModel(
  task: AgentTaskRecord,
  hostedJob?: HostedGenerationJob,
): AgentTaskViewModel {
  const latestAttempt = task.attempts.at(-1)
  const validationState = latestAttempt?.state
  const failed = validationState === 'invalid'
  const succeeded = task.state === 'succeeded'
  const terminalWithoutResult = !latestAttempt && (task.state === 'expired' || task.state === 'revoked')
  const hostedTerminal = hostedJob?.stage === 'failed'
  const hostedActive = Boolean(hostedJob && !['submitted', 'failed'].includes(hostedJob.stage))
  const hostedCopy = hostedJob ? hostedStageCopy[hostedJob.stage] : null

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
    ...(hostedJob ? {
      hostedExecution: {
        provider: hostedJob.provider,
        model: hostedJob.model,
        stage: hostedJob.stage,
      },
      autoRefresh: hostedActive || task.state === 'processing',
    } : {}),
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
        label: latestAttempt ? 'Result received' : hostedCopy?.label ?? 'Waiting for an AI agent',
        description: latestAttempt
          ? 'A .reviewstack result was received and quarantined.'
          : hostedCopy
            ? hostedCopy.description
            : terminalWithoutResult
              ? 'No result was accepted before this task stopped.'
              : 'Run this task with Codex, Gemini, or another compatible agent.',
        ...(latestAttempt
          ? {at: latestAttempt.submittedAt}
          : hostedJob ? {at: hostedJob.updatedAt} : {}),
        elapsed: latestAttempt
          ? 'Received'
          : hostedTerminal
            ? 'Action required'
            : terminalWithoutResult ? 'Stopped' : hostedJob ? 'Running in background' : 'Waiting for external activity',
        state: latestAttempt
          ? 'complete'
          : hostedTerminal || terminalWithoutResult ? 'failed' : 'current',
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
    ...(latestAttempt?.diagnostic || hostedJob?.diagnostic ? {
      diagnostic: {
        code: latestAttempt?.diagnostic?.code ?? hostedJob!.diagnostic!.code,
        message: latestAttempt?.diagnostic?.message ?? hostedJob!.diagnostic!.message,
        details: Object.entries(latestAttempt?.diagnostic?.details ?? {}).map(([label, value]) => ({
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

export function toUnavailableHostedTaskViewModel(job: HostedGenerationJob): AgentTaskViewModel {
  const unavailableJob: HostedGenerationJob = job.stage === 'failed'
    ? job
    : {
        ...job,
        stage: 'failed',
        diagnostic: {
          code: 'TASK_REVOKED',
          message: 'This background task is no longer available because its pull-request mirror was cleared.',
        },
      }
  return toAgentTaskViewModel({
    envelope: job.task,
    createdBy: 'local-user',
    createdAt: job.createdAt,
    tokenDigest: '',
    state: 'revoked',
    attempts: [],
  }, unavailableJob)
}
