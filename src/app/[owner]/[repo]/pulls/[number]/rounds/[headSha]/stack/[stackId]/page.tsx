import {ReviewWorkspace} from '@/components/review-workspace'
import {qnnPr29Workspace, qnnWorkspace} from '@/fixtures/qnn-workspace'
import {fixtureWorkspace} from '@/fixtures/workspace'
import {readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {notFound} from 'next/navigation'

export const dynamic = 'force-dynamic'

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
    return <ReviewWorkspace workspace={fixtureWorkspace} initialCommitId={commit} />
  }
  if (
    owner === 'onnxruntime' &&
    repo === 'onnxruntime-qnn' &&
    number === String(qnnWorkspace.pullRequest.number) &&
    headSha === qnnWorkspace.rounds[0]?.headSha &&
    stackId === qnnWorkspace.activeStack.id
  ) {
    return <ReviewWorkspace workspace={qnnWorkspace} initialCommitId={commit} />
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
  const workspace = await readVerifiedWorkspace(stackId)
  if (
    !workspace ||
    workspace.repository.owner !== owner ||
    workspace.repository.name !== repo ||
    String(workspace.pullRequest.number) !== number ||
    workspace.rounds[0]?.headSha !== headSha
  ) {
    notFound()
  }
  return <ReviewWorkspace workspace={workspace} initialCommitId={commit} />
}
