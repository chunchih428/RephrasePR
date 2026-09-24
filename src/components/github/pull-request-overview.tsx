'use client'

import Link from 'next/link'
import {useEffect, useRef, useState} from 'react'

import {
  pr184Overview,
  staleRoundOverviewFixture,
  lostAccessOverviewFixture,
} from '@/fixtures/github/fixtures'
import type {
  GitHubConnectionState,
  PullRequestOverviewData,
} from '@/fixtures/github/types'
import {
  RateLimitedView,
} from './connection-states'
import {ConnectionStatusBanner} from './connection-status-banner'
import {LostAccessView} from './lost-access-view'
import {
  AlertFillIcon,
  AlertIcon,
  ArrowRightIcon,
  Button,
  CheckCircleFillIcon,
  CounterLabel,
  DiffIcon,
  GitCommitIcon,
  GitCompareIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  LinkExternalIcon,
  ProgressBar,
  ShieldCheckIcon,
  SyncIcon,
  Text,
  UploadIcon,
} from './ui'
import styles from './pull-request-overview.module.css'

interface PullRequestOverviewProps {
  owner: string
  repo: string
  number: string
  initialState?: GitHubConnectionState
  data?: PullRequestOverviewData
  selectedHeadSha?: string
}

export function PullRequestOverview({
  owner,
  repo,
  number,
  initialState = 'connected',
  data = pr184Overview,
  selectedHeadSha,
}: PullRequestOverviewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const versionMenuRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !versionMenuRef.current?.contains(target)) {
        versionMenuRef.current?.removeAttribute('open')
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && versionMenuRef.current?.open) {
        versionMenuRef.current.removeAttribute('open')
        versionMenuRef.current.querySelector('summary')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  // Use the appropriate fixture based on simulated state
  const activeData: PullRequestOverviewData =
    connectionState === 'access-denied'
      ? lostAccessOverviewFixture
      : number === '179'
        ? staleRoundOverviewFixture
        : data

  // Check for lost access security gate
  if (connectionState === 'access-denied' || activeData.accessState === 'lost') {
    return (
      <div className={`page-width ${styles.page}`}>
        <ConnectionStatusBanner
          activeState={connectionState}
          onStateChange={setConnectionState}
        />
        <LostAccessView
          owner={owner}
          repo={repo}
          pullNumber={parseInt(number, 10)}
          revokedAt={activeData.lostAccessNotice?.revokedAt}
          reason={activeData.lostAccessNotice?.reason}
          helpText={activeData.lostAccessNotice?.helpText}
        />
      </div>
    )
  }

  if (connectionState === 'rate-limited') {
    return (
      <div className={`page-width ${styles.page}`}>
        <ConnectionStatusBanner
          activeState={connectionState}
          onStateChange={setConnectionState}
        />
        <RateLimitedView resetsInMinutes={18} />
      </div>
    )
  }

  const {pullRequest, rounds, attentionItems, currentHeadSha} = activeData
  const prBase = `/${owner}/${repo}/pulls/${number}`
  const currentRound = rounds.find((round) => round.state === 'current') ?? rounds[0]
  const selectedRound =
    rounds.find((round) => round.headSha === selectedHeadSha) ?? currentRound ?? rounds[0]
  const selectedOverviewHref = `${prBase}/overview?head=${encodeURIComponent(selectedRound.headSha)}`
  const selectedStackHref = selectedRound.activeStackId
    ? `${prBase}/rounds/${selectedRound.headSha}/stack/${selectedRound.activeStackId}`
    : `${selectedOverviewHref}#active-stack`
  const selectedOriginalHref = `${prBase}/rounds/${selectedRound.headSha}/original${
    selectedRound.activeStackId ? `?stack=${selectedRound.activeStackId}` : ''
  }`
  const selectedChangedUnits =
    selectedRound.changedUnits + selectedRound.addedUnits + selectedRound.removedUnits

  return (
    <div className={`page-width ${styles.page}`}>
      <ConnectionStatusBanner
        activeState={connectionState}
        onStateChange={setConnectionState}
      />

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

      {/* Persistent PR Context Bar */}
      <section className={styles.contextBar} aria-label="Pull request context header">
        <div className={styles.contextLeading}>
          <div className={styles.prIconBubble}>
            {pullRequest.state === 'merged' ? (
              <CheckCircleFillIcon className={styles.mergedIcon} size={20} />
            ) : pullRequest.state === 'closed' ? (
              <AlertIcon className={styles.closedIcon} size={20} />
            ) : (
              <GitPullRequestIcon className={styles.openIcon} size={20} />
            )}
          </div>
          <div>
            <div className={styles.titleLine}>
              <Heading as="h1" className={styles.prTitle}>
                {pullRequest.title}
              </Heading>
              <span className={styles.prNumber}>{`#${number}`}</span>
              {pullRequest.state === 'open' ? (
                <Label variant="success">Open</Label>
              ) : pullRequest.state === 'merged' ? (
                <Label variant="accent">Merged</Label>
              ) : (
                <Label variant="neutral">Closed</Label>
              )}
              {pullRequest.freshness === 'stale' ? (
                <Label variant="attention" className={styles.staleLabel}>
                  <AlertFillIcon size={12} /> Stale
                </Label>
              ) : (
                <Label variant="success">Current</Label>
              )}
            </div>

            <div className={styles.branchLine}>
              <span>
                <strong>{pullRequest.author}</strong> wants to merge into
              </span>
              <code>{pullRequest.baseBranch}</code>
              <span>from</span>
              <code>{pullRequest.headBranch}</code>
              <span className={styles.shaTag}>
                <GitCommitIcon size={14} /> Head <code>{currentHeadSha.slice(0, 7)}</code>
              </span>
            </div>
          </div>
        </div>

        <div className={styles.contextActions}>
          <Button leadingVisual={LinkExternalIcon} disabled title="External links disabled in fixture mode">
            View on GitHub (Read-only)
          </Button>
        </div>
      </section>

      <section className={styles.versionContextBar} aria-label="Selected review version">
        <div className={styles.versionSelectorGroup}>
          <span className={styles.versionContextLabel}>Review version</span>
          <details ref={versionMenuRef} className={styles.versionMenu}>
            <summary
              className={styles.versionMenuTrigger}
              aria-label={`Select review version. Selected ${selectedRound.headSha.slice(0, 7)}`}
            >
              <GitCommitIcon size={16} />
              <code>{selectedRound.headSha.slice(0, 7)}</code>
              <span className={styles.versionMenuChevron} aria-hidden="true">&#9662;</span>
            </summary>
            <div className={styles.versionMenuList}>
              {rounds.map((round) => {
                const isSelected = round.headSha === selectedRound.headSha
                return (
                  <Link
                    key={round.id}
                    href={`${prBase}/overview?head=${encodeURIComponent(round.headSha)}`}
                    className={`${styles.versionMenuItem} ${isSelected ? styles.selectedVersionMenuItem : ''}`}
                    aria-current={isSelected ? 'page' : undefined}
                    onClick={() => versionMenuRef.current?.removeAttribute('open')}
                  >
                    <span className={styles.versionMenuItemMain}>
                      <code>{round.headSha.slice(0, 7)}</code>
                      <span>{round.commitMessage}</span>
                    </span>
                    {round.state === 'current' || round.state === 'stale' ? (
                      <span className={styles.versionMenuItemStatus}>
                        {round.state === 'current' ? 'Current' : 'Stale'}
                      </span>
                    ) : null}
                  </Link>
                )
              })}
            </div>
          </details>
          {selectedRound.state === 'current' || selectedRound.state === 'stale' ? (
            <Label variant={selectedRound.state === 'current' ? 'success' : 'attention'}>
              {selectedRound.state === 'current' ? 'Current' : 'Stale'}
            </Label>
          ) : null}
        </div>

        <div className={styles.versionContextMeta}>
          <span>
            Review Stack{' '}
            <strong>{selectedRound.activeStackTitle ?? 'None'}</strong>
          </span>
          <span className={styles.versionContextDivider} aria-hidden="true">·</span>
          <span>{`${selectedRound.openDirectionsCount} open directions`}</span>
        </div>
      </section>

      {/* Primary PR Navigation Tabs */}
      <nav className={styles.primaryNav} aria-label="Pull request workspace navigation">
        <Link href={selectedOverviewHref} className={styles.activeNavLink}>
          Overview
        </Link>
        <Link href={selectedStackHref} className={styles.navLink}>
          <DiffIcon size={16} /> Review Stack
        </Link>
        <Link
          href={selectedOriginalHref}
          className={styles.navLink}
          title="Source diff for this Head SHA, equivalent to the original GitHub PR diff"
        >
          PR Diff
        </Link>
        <Link href={`${prBase}/rounds/${selectedRound.headSha}/directions`} className={styles.navLink}>
          Directions <CounterLabel>{selectedRound.openDirectionsCount}</CounterLabel>
        </Link>
      </nav>

      <section className={styles.summaryRow} aria-label="Review Stack summary">
        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Review Stack</span>
          <span className={styles.metricGenerator}>
            {selectedRound.activeStackTitle ?? 'No Review Stack'}
          </span>
          <span className={styles.metricSub}>
            {selectedRound.activeStackGenerator ?? 'Generate a stack for this Head SHA to begin review'}
          </span>
        </div>

        <div className={styles.summaryMetricProgress}>
          <span className={styles.metricLabel}>Review Progress</span>
          <div className={styles.summaryProgressBars}>
            <div>
              <div className={styles.progressBarLabel}>
                <span>Senior review</span>
                <strong>
                  {`${selectedRound.seniorApproved}/${selectedRound.seniorTotal}`}
                </strong>
              </div>
              <ProgressBar
                progress={
                  selectedRound.seniorTotal > 0
                    ? (selectedRound.seniorApproved / selectedRound.seniorTotal) * 100
                    : 0
                }
                variant="success"
              />
            </div>
            <div>
              <div className={styles.progressBarLabel}>
                <span>Agent checks</span>
                <strong>
                  {`${selectedRound.agentChecked}/${selectedRound.agentTotal}`}
                </strong>
              </div>
              <ProgressBar
                progress={
                  selectedRound.agentTotal > 0
                    ? (selectedRound.agentChecked / selectedRound.agentTotal) * 100
                    : 0
                }
                variant="accent"
              />
            </div>
          </div>
        </div>
      </section>

      <div className={styles.overviewGrid}>
        <div className={styles.timelineColumn}>
          {!selectedRound.activeStackId ? (
            <section id="active-stack" className={styles.noActiveStackCard} aria-labelledby="no-active-stack-title">
              <div>
                <Heading as="h2" id="no-active-stack-title" className={styles.noActiveStackTitle}>
                  No Review Stack yet
                </Heading>
                <Text className={styles.noActiveStackDescription}>
                  This Head SHA has no verified Review Stack. Content and Directions from other SHAs are intentionally not shown here.
                </Text>
              </div>
              <div className={styles.noActiveStackActions}>
                <Link href={`${prBase}/rounds/${selectedRound.headSha}/original`}>
                  <Button size="small">Open PR Diff</Button>
                </Link>
                <Link href="/tasks/task_fixture_waiting">
                  <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                    Generate Review Stack
                  </Button>
                </Link>
              </div>
            </section>
          ) : (
            <section id="active-stack" className={styles.reviewStackCard} aria-labelledby="review-stack-title">
              <div>
                <span className={styles.metricLabel}>Review Stack ready</span>
                <Heading as="h2" id="review-stack-title" className={styles.reviewStackTitle}>
                  {selectedRound.activeStackTitle}
                </Heading>
                <Text className={styles.reviewStackDescription}>
                  {selectedRound.activeStackGenerator ?? 'Verified generator'}
                </Text>
              </div>
              <Link href={selectedStackHref}>
                <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                  Open Review Stack
                </Button>
              </Link>
            </section>
          )}

          <section className={styles.headUpdateCard} aria-labelledby="head-update-title">
            <div>
              <span className={styles.metricLabel}>Head update</span>
              <Heading as="h2" id="head-update-title" className={styles.headUpdateTitle}>
                {selectedRound.commitMessage}
              </Heading>
              <Text className={styles.headUpdateDescription}>
                {selectedChangedUnits > 0
                  ? `${selectedChangedUnits} review units differ for this SHA.`
                  : 'No Review Stack unit changes are available for this SHA yet.'}
              </Text>
            </div>
            {rounds.length > 1 ? (
              <Link href={`${prBase}/rounds/${selectedRound.headSha}/compare`}>
                <Button size="small" leadingVisual={GitCompareIcon}>
                  Compare Head SHAs
                </Button>
              </Link>
            ) : null}
          </section>
        </div>

        {/* Side Column: Attention Panel & Actions */}
        <aside className={styles.sideColumn} aria-label="Attention required and quick actions">
          <section className={styles.sideCard}>
            <div className={styles.sideCardHeader}>
              <Heading as="h3" className={styles.sideCardTitle}>
                Attention required
              </Heading>
              <CounterLabel>{attentionItems.length}</CounterLabel>
            </div>

            {attentionItems.length === 0 ? (
              <Text className={styles.emptyAttention}>No blocking items or pending escalations.</Text>
            ) : (
              <div className={styles.attentionList}>
                {attentionItems.map((item) => (
                  <div
                    key={item.id}
                    className={`${styles.attentionItem} ${styles[`severity-${item.severity}`]}`}
                  >
                    <div className={styles.attentionHeader}>
                      <Label
                        variant={
                          item.severity === 'high'
                            ? 'danger'
                            : item.severity === 'medium'
                              ? 'attention'
                              : 'neutral'
                        }
                      >
                        {item.kind === 'senior-pending'
                          ? 'Senior action'
                          : item.kind === 'escalated'
                            ? 'Escalation'
                            : item.kind === 'stale-round'
                              ? 'Stale stack'
                              : 'Task notice'}
                      </Label>
                      <span className={styles.attentionSha}>
                        <code>{item.targetSha.slice(0, 7)}</code>
                      </span>
                    </div>

                    <strong className={styles.attentionTitle}>{item.title}</strong>
                    <p className={styles.attentionDescription}>{item.description}</p>

                    {item.targetHref ? (
                      <Link href={item.targetHref} className={styles.linkNoUnderline}>
                        <Button size="small" trailingVisual={ArrowRightIcon}>
                          {item.actionLabel}
                        </Button>
                      </Link>
                    ) : (
                      <Button size="small">{item.actionLabel}</Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={styles.sideCard}>
            <div className={styles.sideCardHeader}>
              <Heading as="h3" className={styles.sideCardTitle}>
                Actions
              </Heading>
            </div>

            <div className={styles.actionList}>
              <Link href="/tasks/task_fixture_waiting" className={styles.linkNoUnderline}>
                <Button block leadingVisual={SyncIcon}>
                  Generate stack with local agent
                </Button>
              </Link>
              <Link href="/agents" className={styles.linkNoUnderline}>
                <Button block leadingVisual={UploadIcon}>
                  Use your own agent
                </Button>
              </Link>
            </div>

            <div className={styles.readOnlyReassurance}>
              <ShieldCheckIcon size={14} className={styles.shieldIcon} />
              <Text>
                All review activity is immutable and stored independently. Review Stack will never modify your GitHub PR.
              </Text>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
