import Link from 'next/link'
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
        <nav className={styles.breadcrumbs} aria-label="Breadcrumb navigation">
          <Link href="/repositories" className={styles.breadcrumbLink}>
            Repositories
          </Link>
          <span className={styles.breadcrumbDivider}>/</span>
          <Link href={`/${owner}/${repo}/pulls`} className={styles.breadcrumbLink}>
            {`${owner} / ${repo}`}
          </Link>
          <span className={styles.breadcrumbDivider}>/</span>
          <span className={styles.breadcrumbCurrent}>{`#${number}`}</span>
        </nav>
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
