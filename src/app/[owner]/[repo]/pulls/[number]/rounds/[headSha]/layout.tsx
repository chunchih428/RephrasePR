import {notFound} from 'next/navigation'
import type {ReactNode} from 'react'

import {PullRequestWorkspaceHeader} from '@/components/github/pull-request-workspace-header'
import styles from '@/components/github/pull-request-overview.module.css'
import {loadPullRequestOverviewData} from '@/server/github/overview-data'

export const dynamic = 'force-dynamic'

export default async function ReviewVersionLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{owner: string; repo: string; number: string; headSha: string}>
}) {
  const {owner, repo, number, headSha} = await params
  const data = await loadPullRequestOverviewData(owner, repo, number)
  if (!data || !data.rounds.some((round) => round.headSha === headSha)) notFound()

  return (
    <div className={styles.roundWorkspacePage}>
      <div className={`page-width review-workspace-width ${styles.roundWorkspaceHeader}`}>
        <PullRequestWorkspaceHeader
          owner={owner}
          repo={repo}
          number={number}
          data={data}
          selectedHeadSha={headSha}
        />
      </div>
      {children}
    </div>
  )
}
