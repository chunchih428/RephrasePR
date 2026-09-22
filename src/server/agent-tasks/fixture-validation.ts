import {
  createValidationAttempt,
  readValidationAttempt,
  readVerifiedAgentResult,
} from '@/server/reviewstack/attempt-store'
import {spawnValidationWorker} from '@/server/reviewstack/spawn-worker'
import type {AgentResultValidationPort} from './ports'

export class FixtureAgentResultValidationAdapter implements AgentResultValidationPort {
  async quarantine(input: Parameters<AgentResultValidationPort['quarantine']>[0]) {
    const created = await createValidationAttempt(input.body, input.originalName, {
      scope: input.taskId,
      taskId: input.taskId,
      target: {
        repository: `${input.binding.owner}/${input.binding.repository}`,
        pullRequestNumber: input.binding.pullRequestNumber,
        baseSha: input.binding.baseSha,
        originalHeadSha: input.binding.originalHeadSha,
      },
    })
    if (created.created || created.attempt.state === 'quarantined') {
      spawnValidationWorker(created.attempt.id)
    }
    return {attemptId: created.attempt.id, created: created.created}
  }

  readAttempt(attemptId: string) {
    return readValidationAttempt(attemptId)
  }

  readResult(attemptId: string) {
    return readVerifiedAgentResult(attemptId)
  }
}
