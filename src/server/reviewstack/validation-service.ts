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
  if (!existing || existing.state === 'verified' || existing.state === 'invalid') return

  await updateValidationAttempt(attemptId, {state: 'validating', diagnostic: undefined})
  try {
    const body = await readQuarantinedBundle(attemptId)
    const bundle = await validateBundleContract(body, fixtureBinding)
    await updateValidationAttempt(attemptId, {
      target: {
        repository: `${bundle.manifest.repository.owner}/${bundle.manifest.repository.name}`,
        pullRequestNumber: bundle.manifest.pullRequestNumber,
        baseSha: bundle.manifest.baseSha,
        originalHeadSha: bundle.manifest.originalHeadSha,
      },
    })
    const result = await validateGitSequence(bundle, attemptId)
    await publishVerifiedAttempt(
      attemptId,
      result.workspace,
      result.originalFiles,
      result.finalTreeSha,
    )
  } catch (error) {
    await updateValidationAttempt(attemptId, {state: 'invalid', diagnostic: toSafeDiagnostic(error)})
  }
}
