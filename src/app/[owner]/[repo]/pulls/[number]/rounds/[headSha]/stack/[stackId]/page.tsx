import {ReviewWorkspace} from '@/components/review-workspace'
import type {PullRequestWorkspace} from '@/domain/review-stack'
import {qnnPr29Workspace, qnnWorkspace} from '@/fixtures/qnn-workspace'
import {fixtureWorkspace} from '@/fixtures/workspace'
import {readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {expandVerifiedDiffContext} from '@/server/reviewstack/actions'
import {
  ensurePersistedVerifiedArtifactStack,
  readPersistedReviewStackWorkspace,
} from '@/server/reviewstack/database-persistence'
import {
  setPersistedRephrasedCommitFileViewed,
  submitPersistedRephrasedCommitReview,
  submitRephrasedCommitReview,
} from '@/server/review-routing/actions'
import {
  readPersistedReviewSnapshot,
} from '@/server/review-routing/database-store'
import {getFixtureReviewRoutingRuntime} from '@/server/review-routing/fixture-runtime'
import {fixtureIdentityEntries} from '@/server/github/fixture/fixture-data'
import {notFound} from 'next/navigation'

export const dynamic = 'force-dynamic'

function reviewStateFor(commitIds: readonly string[]) {
  const runtime = getFixtureReviewRoutingRuntime()
  const actorId = fixtureIdentityEntries[0]?.identity.providerUserId
  if (!runtime || !actorId) return {}
  return Object.fromEntries(commitIds.flatMap((commitId) => {
    const record = runtime.store.getRecord(actorId, commitId)
    return record ? [[commitId, {status: record.state, version: record.version}]] : []
  }))
}

function fixtureReviewWorkspace(workspace: PullRequestWorkspace, initialCommitId?: string) {
  return (
    <ReviewWorkspace
      initialCommitId={initialCommitId}
      initialReviewStates={reviewStateFor(workspace.activeStack.commits.map((item) => item.id))}
      submitReview={submitRephrasedCommitReview}
      workspace={workspace}
    />
  )
}

export default async function StackPage({
  params,
  searchParams,
}: {
  params: Promise<{owner: string; repo: string; number: string; headSha: string; stackId: string}>
  searchParams?: Promise<{commit?: string}>
}) {
  const {owner, repo, number, headSha, stackId} = await params
  const resolvedSearchParams: {commit?: string} = searchParams ? await searchParams : {}
  const {commit} = resolvedSearchParams
  if (
    stackId === fixtureWorkspace.activeStack.id &&
    owner === fixtureWorkspace.repository.owner &&
    repo === fixtureWorkspace.repository.name &&
    number === String(fixtureWorkspace.pullRequest.number) &&
    headSha === fixtureWorkspace.rounds[0]?.headSha
  ) {
    return fixtureReviewWorkspace(fixtureWorkspace, commit)
  }
  if (
    owner === 'onnxruntime' &&
    repo === 'onnxruntime-qnn' &&
    number === String(qnnWorkspace.pullRequest.number) &&
    headSha === qnnWorkspace.rounds[0]?.headSha &&
    stackId === qnnWorkspace.activeStack.id
  ) {
    return fixtureReviewWorkspace(qnnWorkspace, commit)
  }
  if (
    owner === qnnPr29Workspace.repository.owner &&
    repo === qnnPr29Workspace.repository.name &&
    number === String(qnnPr29Workspace.pullRequest.number) &&
    headSha === qnnPr29Workspace.rounds[0]?.headSha &&
    stackId === qnnPr29Workspace.activeStack.id
  ) {
    return <ReviewWorkspace workspace={qnnPr29Workspace} initialCommitId={commit} />
  }
  if (!/^[a-f0-9]{32}$/.test(stackId)) notFound()
  const workspace = await readVerifiedWorkspace(stackId) ?? await readPersistedReviewStackWorkspace(stackId)
  if (
    !workspace ||
    workspace.repository.owner !== owner ||
    workspace.repository.name !== repo ||
    String(workspace.pullRequest.number) !== number ||
    workspace.rounds[0]?.headSha !== headSha
  ) {
    notFound()
  }
  const persisted = await ensurePersistedVerifiedArtifactStack(stackId).catch(() => null)
  const actorId = fixtureIdentityEntries[0]?.identity.providerUserId
  const stableKeys = workspace.activeStack.commits.map((item) => item.id)
  const reviewSnapshot = actorId && persisted
    ? await readPersistedReviewSnapshot(stackId, stableKeys, actorId)
    : {states: {}, submittedComments: {}, viewedFiles: {}}
  const persistedWorkspace: PullRequestWorkspace = {
    ...workspace,
    activeStack: {
      ...workspace.activeStack,
      lifecycle: 'active',
    },
  }
  return (
    <ReviewWorkspace
      expandContext={expandVerifiedDiffContext.bind(null, stackId)}
      initialCommitId={commit}
      initialReviewStates={reviewSnapshot.states}
      initialSubmittedComments={reviewSnapshot.submittedComments}
      initialViewedFiles={reviewSnapshot.viewedFiles}
      setFileViewed={setPersistedRephrasedCommitFileViewed.bind(null, stackId)}
      submitReview={submitPersistedRephrasedCommitReview.bind(null, stackId)}
      workspace={persistedWorkspace}
    />
  )
}
