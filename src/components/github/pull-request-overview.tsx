'use client'

import Link from 'next/link'
import {useState} from 'react'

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
  CommentDiscussionIcon,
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

  const {pullRequest, rounds, attentionItems, currentHeadSha, baseSha} = activeData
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
              <span>·</span>
              <span className={styles.shaTag}>
                <GitCommitIcon size={14} /> Head <code>{currentHeadSha.slice(0, 7)}</code>
              </span>
              <span className={styles.shaTag}>
                Base <code>{baseSha.slice(0, 7)}</code>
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
          <details className={styles.versionMenu}>
            <summary className={styles.versionMenuTrigger}>
              <GitCommitIcon size={16} />
              <code>{selectedRound.headSha.slice(0, 7)}</code>
              <span className={styles.versionMenuChevron} aria-hidden="true">▾</span>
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
                  >
                    <span className={styles.versionMenuItemMain}>
                      <code>{round.headSha.slice(0, 7)}</code>
                      <span>{round.commitMessage}</span>
                    </span>
                    <span className={styles.versionMenuItemStatus}>
                      {round.state === 'current' ? 'Current' : round.state === 'stale' ? 'Stale' : 'Historical'}
                    </span>
                  </Link>
                )
              })}
            </div>
          </details>
          <Label variant={selectedRound.state === 'current' ? 'success' : selectedRound.state === 'stale' ? 'attention' : 'neutral'}>
            {selectedRound.state === 'current' ? 'Current' : selectedRound.state === 'stale' ? 'Stale' : 'Historical'}
          </Label>
        </div>

        <div className={styles.versionContextMeta}>
          <span>
            Base <code>{selectedRound.baseSha.slice(0, 7)}</code>
          </span>
          <span className={styles.versionContextDivider} aria-hidden="true">·</span>
          <span>
            Active Stack{' '}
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
          <CounterLabel>{selectedChangedUnits}</CounterLabel>
        </Link>
        <Link href={selectedOriginalHref} className={styles.navLink}>
          Original Diff
        </Link>
        <Link href={`${prBase}/rounds/${selectedRound.headSha}/compare`} className={styles.navLink}>
          Changes <CounterLabel>{selectedChangedUnits}</CounterLabel>
        </Link>
        <Link href={`${prBase}/rounds/${selectedRound.headSha}/directions`} className={styles.navLink}>
          Directions <CounterLabel>{selectedRound.openDirectionsCount}</CounterLabel>
        </Link>
        <Link href={`${prBase}/rounds/${selectedRound.headSha}/prototype`} className={styles.navLink}>
          Staged PRs
        </Link>
      </nav>

      {/* Spec 02 Section 8: Summary Row */}
      <section className={styles.summaryRow} aria-label="Review history summary">
        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Selected Head SHA</span>
          <div className={styles.metricValueSha}>
            <GitCommitIcon size={16} className={styles.commitIcon} />
            <code>{selectedRound.headSha}</code>
          </div>
          <span className={styles.metricSub}>
            {selectedRound.headSha === currentHeadSha ? 'Current PR head' : `Current PR head: ${currentHeadSha}`}
          </span>
        </div>

        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Review Rounds</span>
          <span className={styles.metricValue}>{rounds.length}</span>
          <span className={styles.metricSub}>1 immutable round per Head SHA</span>
        </div>

        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Active Generator</span>
          <span className={styles.metricGenerator}>
            {selectedRound.activeStackGenerator ?? 'None'}
          </span>
          <span className={styles.metricSub}>
            {selectedRound.activeStackTitle ?? 'No Active Stack for this Head SHA'}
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
        {/* Main Column: Review Round Timeline */}
        <div className={styles.timelineColumn}>
          {!selectedRound.activeStackId ? (
            <section id="active-stack" className={styles.noActiveStackCard} aria-labelledby="no-active-stack-title">
              <div>
                <Heading as="h2" id="no-active-stack-title" className={styles.noActiveStackTitle}>
                  {`No Active Stack for ${selectedRound.headSha.slice(0, 7)}`}
                </Heading>
                <Text className={styles.noActiveStackDescription}>
                  This Review Round has no verified Active Stack. Review Stack content and Directions from other Head SHAs are intentionally not shown.
                </Text>
              </div>
              <div className={styles.noActiveStackActions}>
                <Link href={`${prBase}/rounds/${selectedRound.headSha}/original`}>
                  <Button size="small">Open Original Diff</Button>
                </Link>
                <Link href="/tasks/task_fixture_waiting">
                  <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                    Generate Review Stack
                  </Button>
                </Link>
              </div>
            </section>
          ) : null}

          <div className={styles.sectionHeader}>
            <div>
              <Heading as="h2" className={styles.sectionTitle}>
                Review Round History
              </Heading>
              <Text className={styles.sectionSubtitle}>
                Every push creates an immutable round bound to its exact Base and Head SHA. Older rounds are never rewritten.
              </Text>
            </div>
            {selectedRound.activeStackId ? (
              <Link href={selectedStackHref}>
                <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                  Enter Selected Stack
                </Button>
              </Link>
            ) : null}
          </div>

          <div className={styles.timelineList} role="feed" aria-label="Review rounds list">
            {rounds.map((round) => {
              const isCurrent = round.state === 'current'
              const isStale = round.state === 'stale'
              const roundStackHref = round.activeStackId
                ? `${prBase}/rounds/${round.headSha}/stack/${round.activeStackId}`
                : `${prBase}/rounds/${round.headSha}/original`

              return (
                <article
                  key={round.id}
                  className={`${styles.roundCard} ${
                    isCurrent ? styles.currentRoundCard : isStale ? styles.staleRoundCard : styles.historicalRoundCard
                  }`}
                  aria-labelledby={`round-title-${round.id}`}
                >
                  <div className={styles.roundCardHeader}>
                    <div className={styles.roundTitleGroup}>
                      <div className={styles.roundSequenceBadge}>
                        {`Round ${round.roundNumber}`}
                      </div>

                      {/* Freshness Badge - Acceptance check: current & historical rounds are visually distinct */}
                      {isCurrent ? (
                        <Label variant="success" className={styles.freshnessLabel}>
                          <CheckCircleFillIcon size={12} /> Current
                        </Label>
                      ) : isStale ? (
                        <Label variant="attention" className={styles.freshnessLabel}>
                          <AlertFillIcon size={12} /> Stale
                        </Label>
                      ) : (
                        <Label variant="neutral" className={styles.freshnessLabel}>
                          Historical
                        </Label>
                      )}

                      <span className={styles.roundShaIdentity}>
                        <GitCommitIcon size={14} className={styles.commitIcon} />
                        <span>Head: <code>{round.headSha}</code></span>
                        <span className={styles.shaDivider}>·</span>
                        <span>Base: <code>{round.baseSha}</code></span>
                      </span>
                    </div>

                    <div className={styles.roundCardActions}>
                      <Link
                        href={`${prBase}/overview?head=${encodeURIComponent(round.headSha)}`}
                        className={styles.linkNoUnderline}
                      >
                        <Button
                          size="small"
                          variant={round.headSha === selectedRound.headSha ? 'primary' : 'default'}
                        >
                          {round.headSha === selectedRound.headSha ? 'Selected version' : 'View this version'}
                        </Button>
                      </Link>
                    </div>
                  </div>

                  <p id={`round-title-${round.id}`} className={styles.commitMessage}>
                    {round.commitMessage}
                  </p>

                  {/* Stale round explanation if applicable */}
                  {round.staleReason ? (
                    <div className={styles.staleNoticeBox} role="alert">
                      <AlertFillIcon size={16} className={styles.warningIcon} />
                      <div>
                        <strong>Review Stack stale:</strong> {round.staleReason}
                      </div>
                    </div>
                  ) : null}

                  <div className={styles.roundMetaGrid}>
                    <div className={styles.metaCell}>
                      <span className={styles.cellLabel}>Active Stack Revision:</span>
                      <strong className={styles.cellValue}>
                        {round.activeStackTitle ?? 'No active stack revision'}
                      </strong>
                      <span className={styles.cellSub}>
                        {round.activeStackGenerator ?? 'Awaiting generator task'}
                      </span>
                    </div>

                    <div className={styles.metaCell}>
                      <span className={styles.cellLabel}>Changed Review Units:</span>
                      <div className={styles.unitDeltaGroup}>
                        {round.addedUnits > 0 ? (
                          <span className={styles.unitAdded}>{`+${round.addedUnits} added`}</span>
                        ) : null}
                        {round.changedUnits > 0 ? (
                          <span className={styles.unitChanged}>{`${round.changedUnits} changed`}</span>
                        ) : null}
                        {round.unchangedUnits > 0 ? (
                          <span className={styles.unitUnchanged}>{`${round.unchangedUnits} unchanged`}</span>
                        ) : null}
                        {round.addedUnits === 0 && round.changedUnits === 0 && round.unchangedUnits === 0 ? (
                          <span className={styles.unitNone}>None</span>
                        ) : null}
                      </div>
                    </div>

                    <div className={styles.metaCell}>
                      <span className={styles.cellLabel}>Senior / Agent Progress:</span>
                      <div className={styles.roundProgressMeters}>
                        <span>Senior: <strong>{`${round.seniorApproved}/${round.seniorTotal}`}</strong></span>
                        <span className={styles.dotDivider}>·</span>
                        <span>Agent: <strong>{`${round.agentChecked}/${round.agentTotal}`}</strong></span>
                        {round.openDirectionsCount > 0 ? (
                          <>
                            <span className={styles.dotDivider}>·</span>
                            <span className={styles.directionsSpan}>
                              <CommentDiscussionIcon size={12} /> {`${round.openDirectionsCount} ${round.openDirectionsCount === 1 ? 'direction' : 'directions'}`}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className={styles.roundFooterLinks}>
                    <Link
                      href={roundStackHref}
                      className={styles.roundSubLink}
                    >
                      {round.activeStackId ? 'Open Review Stack' : 'Open Original Diff'}
                    </Link>
                    <span className={styles.footerDivider}>·</span>
                    <Link
                      href={`${prBase}/rounds/${round.headSha}/compare`}
                      className={styles.roundSubLink}
                    >
                      Compare with adjacent rounds
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>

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
              <Link
                href={`${prBase}/rounds/${selectedRound.headSha}/compare`}
                className={styles.linkNoUnderline}
              >
                <Button block leadingVisual={GitCompareIcon}>
                  Compare review rounds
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
