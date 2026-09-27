import {redirect, notFound} from 'next/navigation'

import {EmptyReviewStack} from '@/components/empty-review-stack'
import {loadPullRequestOverviewData} from '@/server/github/overview-data'
import {hostedAgentAvailability} from '@/server/hosted-agents/configuration'
import {findLatestVerifiedAttemptForTarget} from '@/server/reviewstack/attempt-store'

export const dynamic = 'force-dynamic'

export default async function EmptyStackPage({
  params,
}: {
  params: Promise<{owner: string; repo: string; number: string; headSha: string}>
}) {
  const {owner, repo, number, headSha} = await params
  const data = await loadPullRequestOverviewData(owner, repo, number)
  const round = data?.rounds.find((candidate) => candidate.headSha === headSha)
  if (!data || !round) notFound()
  if (round.activeStackId) {
    redirect(`/${owner}/${repo}/pulls/${number}/rounds/${headSha}/stack/${round.activeStackId}`)
  }
  const verifiedDraft = await findLatestVerifiedAttemptForTarget({
    repository: `${owner}/${repo}`,
    pullRequestNumber: data.pullRequest.number,
    baseSha: data.pullRequest.baseSha,
    originalHeadSha: data.pullRequest.headSha,
  })
  if (verifiedDraft) {
    redirect(`/${owner}/${repo}/pulls/${number}/rounds/${headSha}/stack/${verifiedDraft.id}`)
  }
  if (!data.pullRequest.activeRoundId) notFound()

  return (
    <EmptyReviewStack
      owner={owner}
      repository={repo}
      pullRequestNumber={data.pullRequest.number}
      reviewRoundId={round.id}
      baseSha={data.pullRequest.baseSha}
      headSha={data.pullRequest.headSha}
      hostedAgent={hostedAgentAvailability()}
    />
  )
}
