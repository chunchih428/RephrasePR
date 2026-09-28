import {
  publishVerifiedAttempt,
  readQuarantinedBundle,
  readValidationAttempt,
  updateValidationAttempt,
} from './attempt-store'
import {validateBundleContract} from './bundle-validator'
import {toSafeDiagnostic} from './errors'
import {fixtureBinding, validateGitSequence} from './git-validator'

export async function runValidationAttempt(attemptId: string) {
  const existing = await readValidationAttempt(attemptId)
  if (!existing || !['quarantined', 'validating'].includes(existing.state)) return

  await updateValidationAttempt(attemptId, {state: 'validating', diagnostic: undefined})
  try {
    const body = await readQuarantinedBundle(attemptId)
    const binding = existing.target
      ? {
          owner: existing.target.repository.split('/')[0]!,
          repository: existing.target.repository.split('/')[1]!,
          pullRequestNumber: existing.target.pullRequestNumber,
          baseSha: existing.target.baseSha,
          originalHeadSha: existing.target.originalHeadSha,
        }
      : fixtureBinding
    const bundle = await validateBundleContract(body, binding, existing.taskId)
    await updateValidationAttempt(attemptId, {
      target: {
        repository: `${bundle.manifest.repository.owner}/${bundle.manifest.repository.name}`,
        pullRequestNumber: bundle.manifest.pullRequestNumber,
        baseSha: bundle.manifest.baseSha,
        originalHeadSha: bundle.manifest.originalHeadSha,
      },
    })
    const result = await validateGitSequence(bundle, attemptId)
    const latest = await readValidationAttempt(attemptId)
    if (!latest || latest.state !== 'validating') return
    await publishVerifiedAttempt(
      attemptId,
      result.workspace,
      result.originalFiles,
      result.finalTreeSha,
      bundle.result,
    )
  } catch (error) {
    if ((await readValidationAttempt(attemptId))?.state === 'invalid') return
    await updateValidationAttempt(attemptId, {state: 'invalid', diagnostic: toSafeDiagnostic(error)})
  }
}
