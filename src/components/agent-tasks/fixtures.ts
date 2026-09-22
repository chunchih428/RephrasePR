import type {AgentTaskMilestone, AgentTaskViewModel} from './types'

const target = {
  repository: 'octo-labs/checkout-platform',
  pullRequestNumber: 184,
  baseSha: 'ad982e1f6f7e30ab925f42907c8c74fde79845bf',
  originalHeadSha: 'c31d4a73c4aa4bfa0d8ee90d9cbdfc906cfc3221',
} as const

const completedCreation: AgentTaskMilestone = {
  id: 'created',
  label: 'Task issued',
  description: 'The task was bound to this repository, pull request, and exact SHA pair.',
  at: '2026-09-21T08:42:00.000Z',
  elapsed: '14 minutes ago',
  state: 'complete',
}

function command(taskId: string) {
  return `npm run reviewstack -- task pull ${taskId} --output task.json`
}

function waitingTask(taskId: string): AgentTaskViewModel {
  return {
    id: taskId,
    capability: 'generate_stack',
    state: 'open',
    ...target,
    protocolVersion: '1.0',
    createdAt: '2026-09-21T08:42:00.000Z',
    expiresAt: '2026-09-21T09:42:00.000Z',
    cliCommand: command(taskId),
    milestones: [
      completedCreation,
      {
        id: 'waiting',
        label: 'Waiting for your agent',
        description: 'Pull this task with a compatible local agent or the reference SKILL.',
        elapsed: 'Waiting for external activity',
        state: 'current',
      },
      {
        id: 'validation',
        label: 'Server validation',
        description: 'A pushed result will be quarantined and independently validated.',
        elapsed: 'Not started',
        state: 'pending',
      },
    ],
  }
}

const invalidTask: AgentTaskViewModel = {
  ...waitingTask('task_fixture_invalid'),
  state: 'open',
  milestones: [
    completedCreation,
    {
      id: 'result',
      label: 'Result uploaded',
      description: 'A result bundle was received from Local Gemini CLI.',
      at: '2026-09-21T08:49:00.000Z',
      elapsed: '7 minutes ago',
      state: 'complete',
    },
    {
      id: 'invalid',
      label: 'Validation failed',
      description: 'The result remains non-reviewable. The task can be repaired and pushed again.',
      at: '2026-09-21T08:50:00.000Z',
      elapsed: '6 minutes ago',
      state: 'failed',
    },
  ],
  diagnostic: {
    code: 'FINAL_TREE_MISMATCH',
    message: 'The final patch sequence does not reproduce the Original Head tree.',
    details: [
      {label: 'First failing unit', value: 'Reframed Commit 4'},
      {label: 'Next step', value: 'Repair the local result, validate it again, then repeat the push.'},
    ],
  },
}

const validTask: AgentTaskViewModel = {
  ...waitingTask('task_fixture_succeeded'),
  state: 'succeeded',
  milestones: [
    completedCreation,
    {
      id: 'result',
      label: 'Result uploaded',
      description: 'A result bundle was received from Local Codex.',
      at: '2026-09-21T08:48:00.000Z',
      elapsed: '8 minutes ago',
      state: 'complete',
    },
    {
      id: 'valid',
      label: 'Stack verified',
      description: 'Every patch applied in order and the final Git tree matches Original Head.',
      at: '2026-09-21T08:50:00.000Z',
      elapsed: '6 minutes ago',
      state: 'complete',
    },
  ],
  revisionUrl:
    '/octo-labs/checkout-platform/pulls/184/rounds/c31d4a7/stack/fixture-revision-2',
}

export function getFixtureAgentTask(taskId: string): AgentTaskViewModel {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(taskId)) {
    throw new Error('Invalid fixture task ID.')
  }
  if (taskId === invalidTask.id) return invalidTask
  if (taskId === validTask.id) return validTask
  return waitingTask(taskId)
}
