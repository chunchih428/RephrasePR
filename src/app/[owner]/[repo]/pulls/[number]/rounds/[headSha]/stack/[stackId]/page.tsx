import {ReviewWorkspace} from '@/components/review-workspace'
import {qnnWorkspace} from '@/fixtures/qnn-workspace'
import {fixtureWorkspace} from '@/fixtures/workspace'
import {readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {notFound} from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function StackPage({
  params,
}: {
  params: Promise<{owner: string; repo: string; number: string; headSha: string; stackId: string}>
}) {
  const {owner, repo, number, headSha, stackId} = await params
  if (stackId === fixtureWorkspace.activeStack.id) {
    return <ReviewWorkspace workspace={fixtureWorkspace} />
  }
  if (
    owner === 'onnxruntime' &&
    repo === 'onnxruntime-qnn' &&
    (stackId === qnnWorkspace.activeStack.id || stackId.startsWith('stack-qnn'))
  ) {
    return <ReviewWorkspace workspace={qnnWorkspace} />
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
  return <ReviewWorkspace workspace={workspace} />
}
