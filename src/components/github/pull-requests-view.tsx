'use client'

import {
  AlertFillIcon,
  AlertIcon,
  ArrowRightIcon,
  CheckCircleFillIcon,
  CommentDiscussionIcon,
  DiffIcon,
  GitCommitIcon,
  GitPullRequestIcon,
  SearchIcon,
} from '@primer/octicons-react'
import {
  Button,
  CounterLabel,
  Heading,
  Label,
  ProgressBar,
  Text,
  TextInput,
} from '@primer/react'
import Link from 'next/link'
import {useMemo, useState} from 'react'

import {Octicon} from '@/components/octicon'
import {defaultPullRequests} from '@/fixtures/github/fixtures'
import type {
  GitHubConnectionState,
  GitHubPullRequestSummary,
} from '@/fixtures/github/types'
import {
  EmptyRepositoryView,
  LoadingSkeletonView,
  RateLimitedView,
} from './connection-states'
import {ConnectionStatusBanner} from './connection-status-banner'
import {LostAccessView} from './lost-access-view'
import styles from './pull-requests-view.module.css'

interface PullRequestsViewProps {
  owner: string
  repo: string
  initialState?: GitHubConnectionState
  pullRequests?: GitHubPullRequestSummary[]
}

export function PullRequestsView({
  owner,
  repo,
  initialState = 'connected',
  pullRequests,
}: PullRequestsViewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [searchQuery, setSearchQuery] = useState('')
  const [stateFilter, setStateFilter] = useState<'all' | 'open' | 'closed'>('all')

  const repositoryFullName = `${owner}/${repo}`
  const rawPullRequests = useMemo(
    () => pullRequests ?? defaultPullRequests[repositoryFullName] ?? [],
    [pullRequests, repositoryFullName],
  )

  // Spec 02 Section 7: Default sort places assigned or stale work first.
  const sortedAndFilteredPRs = useMemo(() => {
    return rawPullRequests
      .filter((pr) => {
        const matchesSearch =
          pr.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          pr.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
          pr.number.toString().includes(searchQuery)
        const matchesState =
          stateFilter === 'all' ||
          (stateFilter === 'open' && pr.state === 'open') ||
          (stateFilter === 'closed' && (pr.state === 'closed' || pr.state === 'merged'))
        return matchesSearch && matchesState
      })
      .sort((a, b) => {
        // Priority 1: Assigned to current user
        if (a.assignedToUser && !b.assignedToUser) return -1
        if (!a.assignedToUser && b.assignedToUser) return 1

        // Priority 2: Stale review stack requiring re-generation
        if (a.freshness === 'stale' && b.freshness !== 'stale') return -1
        if (a.freshness !== 'stale' && b.freshness === 'stale') return 1

        // Priority 3: Open state before closed/merged
        if (a.state === 'open' && b.state !== 'open') return -1
        if (a.state !== 'open' && b.state === 'open') return 1

        // Priority 4: Recency
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [rawPullRequests, searchQuery, stateFilter])

  const openCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state === 'open').length,
    [rawPullRequests],
  )
  const closedCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state !== 'open').length,
    [rawPullRequests],
  )

  return (
    <div className={`page-width ${styles.page}`}>
      <ConnectionStatusBanner
        activeState={connectionState}
        onStateChange={setConnectionState}
      />

      {connectionState === 'access-denied' ? (
        <LostAccessView
          owner={owner}
          repo={repo}
          reason="Repository collaborator access expired or was revoked."
        />
      ) : connectionState === 'rate-limited' ? (
        <RateLimitedView resetsInMinutes={16} />
      ) : connectionState === 'loading' ? (
        <LoadingSkeletonView label={`Loading pull requests for ${owner}/${repo}…`} />
      ) : connectionState === 'empty' || rawPullRequests.length === 0 ? (
        <EmptyRepositoryView owner={owner} repo={repo} />
      ) : (
        <>
          <nav className={styles.breadcrumbs} aria-label="Repository navigation">
            <Link href="/repositories" className={styles.breadcrumbLink}>
              Repositories
            </Link>
            <span className={styles.breadcrumbDivider}>/</span>
            <span className={styles.breadcrumbCurrent}>
              <strong>{owner}</strong> / {repo}
            </span>
          </nav>

          <section className={styles.headerRow}>
            <div>
              <div className={styles.titleLine}>
                <Heading as="h1" className={styles.title}>
                  Pull requests
                </Heading>
                <Label variant="secondary">Read-only</Label>
              </div>
              <Text className={styles.subtitle}>
                Review rounds are pinned to immutable Git Head SHAs. Review Stack never modifies GitHub branches.
              </Text>
            </div>

            <div className={styles.headerActions}>
              <Link
                href={`/${owner}/${repo}/pulls/184/overview`}
                className={styles.fixtureDirectLink}
              >
                <Button leadingVisual={DiffIcon}>Open fixture PR #184 overview</Button>
              </Link>
            </div>
          </section>

          <section className={styles.filterBar} aria-label="Filter pull requests">
            <div className={styles.stateSegmented} role="group" aria-label="Filter by pull request state">
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'all' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('all')}
                aria-pressed={stateFilter === 'all'}
              >
                All <CounterLabel>{rawPullRequests.length}</CounterLabel>
              </button>
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'open' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('open')}
                aria-pressed={stateFilter === 'open'}
              >
                <Octicon icon={GitPullRequestIcon} className={styles.openIcon} size={14} />
                Open <CounterLabel>{openCount}</CounterLabel>
              </button>
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'closed' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('closed')}
                aria-pressed={stateFilter === 'closed'}
              >
                <Octicon icon={CheckCircleFillIcon} className={styles.closedIcon} size={14} />
                Closed / Merged <CounterLabel>{closedCount}</CounterLabel>
              </button>
            </div>

            <TextInput
              aria-label="Filter pull requests"
              leadingVisual={SearchIcon}
              placeholder="Search by title, author, or #number…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </section>

          <div className={styles.prList} role="table" aria-label="Pull request table">
            <div className={styles.tableHeader} role="row">
              <span className={styles.colTitle} role="columnheader">Pull request</span>
              <span className={styles.colSha} role="columnheader">Head SHA</span>
              <span className={styles.colStack} role="columnheader">Review Stack</span>
              <span className={styles.colProgress} role="columnheader">Progress</span>
              <span className={styles.colActions} role="columnheader">Actions</span>
            </div>

            {sortedAndFilteredPRs.map((pr) => {
              const overviewHref = `/${owner}/${repo}/pulls/${pr.number}/overview`
              const stackHref = pr.activeStackId
                ? `/${owner}/${repo}/pulls/${pr.number}/rounds/${pr.headSha}/stack/${pr.activeStackId}`
                : `/${owner}/${repo}/pulls/${pr.number}/rounds/${pr.headSha}/original`

              return (
                <div
                  key={pr.number}
                  className={`${styles.prRow} ${pr.assignedToUser ? styles.assignedRow : ''}`}
                  role="row"
                >
                  <div className={styles.cellTitle} role="cell">
                    <div className={styles.prIconLine}>
                      <Octicon
                        icon={
                          pr.state === 'merged'
                            ? CheckCircleFillIcon
                            : pr.state === 'closed'
                              ? AlertIcon
                              : GitPullRequestIcon
                        }
                        className={
                          pr.state === 'merged'
                            ? styles.mergedIcon
                            : pr.state === 'closed'
                              ? styles.closedIcon
                              : styles.openIcon
                        }
                        size={18}
                      />
                      <div>
                        <div className={styles.prHeadingLine}>
                          <Link href={overviewHref} className={styles.prTitleLink}>
                            <strong>{`#${pr.number}`}</strong> {pr.title}
                          </Link>
                          {pr.state === 'open' ? (
                            <Label variant="success">Open</Label>
                          ) : pr.state === 'merged' ? (
                            <Label variant="done">Merged</Label>
                          ) : (
                            <Label variant="secondary">Closed</Label>
                          )}
                          {pr.freshness === 'stale' ? (
                            <Label variant="attention" className={styles.staleBadge}>
                              <Octicon icon={AlertFillIcon} size={12} /> Stale
                            </Label>
                          ) : null}
                          {pr.assignedToUser ? (
                            <Label variant="accent" className={styles.assignedBadge}>
                              Assigned to you
                            </Label>
                          ) : null}
                        </div>

                        <div className={styles.prMetaLine}>
                          <span>by <strong>{pr.author}</strong></span>
                          <span>·</span>
                          <span>
                            into <code>{pr.baseBranch}</code> from <code>{pr.headBranch}</code>
                          </span>
                          {pr.roundCount === undefined ? null : (
                            <>
                              <span>·</span>
                              <span>{pr.roundCount} {pr.roundCount === 1 ? 'round' : 'rounds'}</span>
                            </>
                          )}
                          {pr.openDirectionsCount > 0 ? (
                            <>
                              <span>·</span>
                              <span className={styles.directionsMeta}>
                                <Octicon icon={CommentDiscussionIcon} size={14} />
                                {`${pr.openDirectionsCount} ${pr.openDirectionsCount === 1 ? 'direction' : 'directions'}`}
                              </span>
                            </>
                          ) : null}
                        </div>

                        {pr.staleReason ? (
                          <div className={styles.staleNotice} role="note">
                            <Octicon icon={AlertFillIcon} size={12} className={styles.attentionIcon} />
                            <span>{pr.staleReason}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className={styles.cellSha} role="cell">
                    <div className={styles.shaDisplay}>
                      <Octicon icon={GitCommitIcon} size={14} className={styles.commitIcon} />
                      <code>{pr.headSha.slice(0, 7)}</code>
                    </div>
                    <span className={styles.shaBase}>base: <code>{pr.baseSha.slice(0, 7)}</code></span>
                  </div>

                  <div className={styles.cellStack} role="cell">
                    {pr.activeStackTitle ? (
                      <div className={styles.stackInfo}>
                        <span className={styles.stackTitle}>{pr.activeStackTitle}</span>
                        <Label
                          variant={
                            pr.activeStackStatus === 'verified'
                              ? 'success'
                              : pr.activeStackStatus === 'draft'
                                ? 'attention'
                                : 'secondary'
                          }
                        >
                          {pr.activeStackStatus === 'verified' ? 'Verified' : 'Draft'}
                        </Label>
                      </div>
                    ) : (
                      <span className={styles.noStackText}>No active stack</span>
                    )}
                  </div>

                  <div className={styles.cellProgress} role="cell">
                    {pr.seniorTotal > 0 || pr.agentTotal > 0 ? (
                      <div className={styles.progressContainer}>
                        <div className={styles.progressRow}>
                          <span className={styles.progressLabel}>
                            Senior <strong>{`${pr.seniorApproved}/${pr.seniorTotal}`}</strong>
                          </span>
                          <ProgressBar
                            progress={
                              pr.seniorTotal > 0 ? (pr.seniorApproved / pr.seniorTotal) * 100 : 0
                            }
                            aria-label={`Senior review: ${pr.seniorApproved} of ${pr.seniorTotal} approved`}
                          />
                        </div>
                        <div className={styles.progressRow}>
                          <span className={styles.progressLabel}>
                            Agent <strong>{`${pr.agentChecked}/${pr.agentTotal}`}</strong>
                          </span>
                          <ProgressBar
                            progress={
                              pr.agentTotal > 0 ? (pr.agentChecked / pr.agentTotal) * 100 : 0
                            }
                            aria-label={`Agent checks: ${pr.agentChecked} of ${pr.agentTotal} passed`}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className={styles.mutedCaption}>No review units</span>
                    )}
                  </div>

                  <div className={styles.cellActions} role="cell">
                    <Link href={overviewHref} className={styles.actionBtnLink}>
                      <Button size="small">Overview</Button>
                    </Link>
                    <Link href={stackHref} className={styles.actionBtnLink}>
                      <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                        Review
                      </Button>
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
