import {OriginalDiffWorkspace} from '@/components/original-diff-workspace'
import {fixtureOriginalDiffFiles} from '@/fixtures/original-diff'
import {qnnOriginalDiffFiles, qnnWorkspace} from '@/fixtures/qnn-workspace'
import {fixtureWorkspace} from '@/fixtures/workspace'
import {readVerifiedOriginalDiff, readVerifiedWorkspace} from '@/server/reviewstack/attempt-store'
import {notFound} from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function OriginalDiffPage({
  params,
  searchParams,
}: {
  params: Promise<{owner: string; repo: string; number: string; headSha: string}>
  searchParams: Promise<{stack?: string}>
}) {
  const route = await params
  const {stack} = await searchParams
  if (route.owner === 'onnxruntime' && route.repo === 'onnxruntime-qnn') {
    return (
      <OriginalDiffWorkspace
        workspace={qnnWorkspace}
        files={qnnOriginalDiffFiles}
      />
    )
  }
  if (!stack || stack === fixtureWorkspace.activeStack.id) {
    return (
      <OriginalDiffWorkspace
        workspace={fixtureWorkspace}
        files={fixtureOriginalDiffFiles}
      />
    )
  }
  if (!/^[a-f0-9]{32}$/.test(stack)) notFound()
  const [workspace, files] = await Promise.all([
    readVerifiedWorkspace(stack),
    readVerifiedOriginalDiff(stack),
  ])
  if (
    !workspace ||
    !files ||
    workspace.repository.owner !== route.owner ||
    workspace.repository.name !== route.repo ||
    String(workspace.pullRequest.number) !== route.number ||
    workspace.rounds[0]?.headSha !== route.headSha
  ) {
    notFound()
  }
  return (
    <OriginalDiffWorkspace
      workspace={workspace}
      files={files}
    />
  )
}
