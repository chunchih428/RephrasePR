'use client'

import Link from 'next/link'
import {useMemo, useState} from 'react'

import {defaultPullRequests, defaultRepositories} from '@/fixtures/github/fixtures'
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
import {
  AlertFillIcon,
  AlertIcon,
  Button,
  CheckCircleFillIcon,
  CommentDiscussionIcon,
  CounterLabel,
  DiffIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  MirrorIcon,
  SearchIcon,
  Text,
  TextInput,
} from './ui'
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
  const repoMeta = useMemo(
    () => defaultRepositories.find((r) => r.fullName === repositoryFullName),
    [repositoryFullName],
  )
  const rawPullRequests = useMemo(
    () => pullRequests ?? defaultPullRequests[repositoryFullName] ?? [],
    [pullRequests, repositoryFullName],
  )

  const sortedAndFilteredPRs = useMemo(() => {
    return rawPullRequests
      .filter((pr) => {
        const matchesSearch =
          pr.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          pr.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
          `#${pr.number}`.includes(searchQuery)
        const matchesState =
          stateFilter === 'all'
            ? true
            : stateFilter === 'open'
              ? pr.state === 'open'
              : pr.state === 'closed' || pr.state === 'merged'
        return matchesSearch && matchesState
      })
      .sort((a, b) => {
        // Priority 1: Assigned to current user
        if (a.assignedToUser && !b.assignedToUser) return -1
        if (!a.assignedToUser && b.assignedToUser) return 1
        // Priority 2: PRs whose current round needs Review Stack attention.
        const aNeedsStackAttention = a.activeStackStatus === 'none' || a.freshness === 'stale'
        const bNeedsStackAttention = b.activeStackStatus === 'none' || b.freshness === 'stale'
        if (aNeedsStackAttention && !bNeedsStackAttention) return -1
        if (!aNeedsStackAttention && bNeedsStackAttention) return 1
        // Priority 3: Recently updated
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [rawPullRequests, searchQuery, stateFilter])

  const openCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state === 'open').length,
    [rawPullRequests],
  )
  const closedCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state === 'closed' || pr.state === 'merged').length,
    [rawPullRequests],
  )

  return (
    <div className={`page-width ${styles.page}`}>
      <ConnectionStatusBanner
        activeState={connectionState}
        onStateChange={setConnectionState}
      />

      {connectionState === 'disconnected' ? (
        <EmptyRepositoryView owner={owner} repo={repo} />
      ) : connectionState === 'access-denied' ? (
        <LostAccessView
          owner={owner}
          repo={repo}
          reason="Repository collaborator access expired or was revoked by the organization administrator."
        />
      ) : connectionState === 'rate-limited' ? (
        <RateLimitedView resetsInMinutes={14} />
      ) : connectionState === 'loading' ? (
        <LoadingSkeletonView label={`Loading pull requests for ${owner}/${repo}…`} />
      ) : rawPullRequests.length === 0 ? (
        <EmptyRepositoryView owner={owner} repo={repo} />
      ) : (
        <>
          <nav className={styles.breadcrumbs} aria-label="Repository breadcrumb">
            <Link href="/repositories" className={styles.breadcrumbLink}>Repositories</Link>
            <span className={styles.breadcrumbDivider}>/</span>
            <Link href="/repositories" className={styles.breadcrumbLink}>{owner}</Link>
            <span className={styles.breadcrumbDivider}>/</span>
            <span className={styles.breadcrumbCurrent}>{repo}</span>
          </nav>

          {repoMeta?.dataSource === 'local-fixture' && (
            <div className={styles.targetMirrorBanner}>
              <div className={styles.mirrorHeaderLine}>
                <Label variant="accent">
                  <MirrorIcon size={12} /> Local fixture
                </Label>
                <span className={styles.mirrorTargetUrlText}>
                  Fixture models: <strong>{repoMeta.fixtureSourceUrl}</strong>
                </span>
                <span className={styles.mirrorStatusPill}>
                  <CheckCircleFillIcon size={12} /> Offline · Read-only
                </span>
              </div>
              <p className={styles.mirrorDescriptionText}>
                This route uses deterministic local fixture data. No repository was cloned, fetched, or synchronized, and no external network request is made.
              </p>
            </div>
          )}

          <section className={styles.headerRow}>
            <div>
              <div className={styles.titleLine}>
                <Heading as="h1" className={styles.title}>Pull requests</Heading>
                <Label variant="neutral">{`${rawPullRequests.length} total`}</Label>
              </div>
              <Text className={styles.subtitle}>
                Inspect immutable Review Rounds and launch Review Stack workspaces.
              </Text>
            </div>

            {rawPullRequests.length > 0 && (
              <div className={styles.headerActions}>
                <Link
                  href={`/${owner}/${repo}/pulls/${rawPullRequests[0].number}/overview`}
                  className={styles.fixtureDirectLink}
                >
                  <Button leadingVisual={DiffIcon}>
                    Open PR #{rawPullRequests[0].number} overview
                  </Button>
                </Link>
              </div>
            )}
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
                <GitPullRequestIcon className={styles.openIcon} size={14} />
                Open <CounterLabel>{openCount}</CounterLabel>
              </button>
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'closed' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('closed')}
                aria-pressed={stateFilter === 'closed'}
              >
                <CheckCircleFillIcon className={styles.closedIcon} size={14} />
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
              <span className={styles.colTitle} role="columnheader">Pull requests</span>
            </div>

            {sortedAndFilteredPRs.map((pr) => {
              const overviewHref = `/${owner}/${repo}/pulls/${pr.number}/overview`

              return (
                <div
                  key={pr.number}
                  className={`${styles.prRow} ${pr.assignedToUser ? styles.assignedRow : ''}`}
                  role="row"
                >
                  <div className={styles.cellTitle} role="cell">
                    <div className={styles.prIconLine}>
                      {pr.state === 'merged' ? (
                        <CheckCircleFillIcon className={styles.mergedIcon} size={18} />
                      ) : pr.state === 'closed' ? (
                        <AlertIcon className={styles.closedIcon} size={18} />
                      ) : (
                        <GitPullRequestIcon className={styles.openIcon} size={18} />
                      )}
                      <div className={styles.prBody}>
                        <div className={styles.prHeadingLine}>
                          <Link href={overviewHref} className={styles.prTitleLink}>
                            <strong>{`#${pr.number}`}</strong> {pr.title}
                          </Link>
                          {pr.state === 'open' ? (
                            <Label variant="success">Open</Label>
                          ) : pr.state === 'merged' ? (
                            <Label variant="accent">Merged</Label>
                          ) : (
                            <Label variant="neutral">Closed</Label>
                          )}
                          {pr.activeStackStatus === 'none' ? (
                            <Label variant="attention" className={styles.staleBadge}>
                              <AlertFillIcon size={12} /> Needs Review Stack
                            </Label>
                          ) : pr.freshness === 'stale' ? (
                            <Label variant="attention" className={styles.staleBadge}>
                              <AlertFillIcon size={12} /> Stale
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
                          <span>·</span>
                          <span>{pr.roundCount} {pr.roundCount === 1 ? 'round' : 'rounds'}</span>
                          {pr.openDirectionsCount > 0 ? (
                            <>
                              <span>·</span>
                              <span className={styles.directionsMeta}>
                                <CommentDiscussionIcon size={14} />
                                {`${pr.openDirectionsCount} ${pr.openDirectionsCount === 1 ? 'direction' : 'directions'}`}
                              </span>
                            </>
                          ) : null}
                        </div>

                        {pr.staleReason ? (
                          <div className={styles.staleNotice} role="note">
                            <AlertFillIcon size={12} className={styles.attentionIcon} />
                            <span>{pr.staleReason}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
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
