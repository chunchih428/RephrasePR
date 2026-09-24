import {OriginalDiffWorkspace} from '@/components/original-diff-workspace'
import {fixtureOriginalDiffFiles} from '@/fixtures/original-diff'
import {
  qnnOriginalDiffFiles,
  qnnPr29OriginalDiffFiles,
  qnnPr38OriginalDiffFiles,
} from '@/fixtures/qnn-workspace'
import {getPullRequestOverviewData} from '@/fixtures/github'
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
  const overview = getPullRequestOverviewData(route.owner, route.repo, route.number)
  const selectedRound = overview?.rounds.find((round) => round.headSha === route.headSha)

  if (route.owner === 'onnxruntime' && route.repo === 'onnxruntime-qnn') {
    if (!overview || !selectedRound) notFound()
    const files = route.number === '29'
      ? qnnPr29OriginalDiffFiles
      : route.number === '38'
        ? qnnPr38OriginalDiffFiles
        : route.number === '42'
          ? qnnOriginalDiffFiles
          : null
    if (!files) notFound()
    return (
      <OriginalDiffWorkspace
        files={files}
        reviewStackHref={selectedRound.activeStackId
          ? `/${route.owner}/${route.repo}/pulls/${route.number}/rounds/${route.headSha}/stack/${selectedRound.activeStackId}`
          : undefined}
      />
    )
  }
  if ((!stack || stack === fixtureWorkspace.activeStack.id) && overview && selectedRound) {
    return (
      <OriginalDiffWorkspace
        files={fixtureOriginalDiffFiles}
        reviewStackHref={selectedRound.activeStackId
          ? `/${route.owner}/${route.repo}/pulls/${route.number}/rounds/${route.headSha}/stack/${selectedRound.activeStackId}`
          : undefined}
      />
    )
  }
  if (!stack || !/^[a-f0-9]{32}$/.test(stack)) notFound()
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
      files={files}
      reviewStackHref={`/${route.owner}/${route.repo}/pulls/${route.number}/rounds/${route.headSha}/stack/${workspace.activeStack.id}`}
    />
  )
}
