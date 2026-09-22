'use client'

import {
  AlertFillIcon,
  AlertIcon,
  ArrowRightIcon,
  CheckCircleFillIcon,
  CommentDiscussionIcon,
  DiffIcon,
  GitCommitIcon,
  GitCompareIcon,
  GitPullRequestIcon,
  LinkExternalIcon,
  ShieldCheckIcon,
  SyncIcon,
  UploadIcon,
} from '@primer/octicons-react'
import {
  Button,
  CounterLabel,
  Heading,
  Label,
  ProgressBar,
  Text,
} from '@primer/react'
import Link from 'next/link'
import {useState} from 'react'

import {Octicon} from '@/components/octicon'
import {
  fixtureStackRevisions,
  StackRevisionSwitcher,
} from '@/components/stack-revisions'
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
import styles from './pull-request-overview.module.css'

interface PullRequestOverviewProps {
  owner: string
  repo: string
  number: string
  initialState?: GitHubConnectionState
  data?: PullRequestOverviewData
}

export function PullRequestOverview({
  owner,
  repo,
  number,
  initialState = 'connected',
  data = pr184Overview,
}: PullRequestOverviewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [selectedRevisionId, setSelectedRevisionId] = useState('fixture-revision-2')
  const [activeRevisionId, setActiveRevisionId] = useState('fixture-revision-1')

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
  const activeRound = rounds.find((r) => r.state === 'current') ?? rounds[0]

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
            <Octicon
              icon={
                pullRequest.state === 'merged'
                  ? CheckCircleFillIcon
                  : pullRequest.state === 'closed'
                    ? AlertIcon
                    : GitPullRequestIcon
              }
              className={
                pullRequest.state === 'merged'
                  ? styles.mergedIcon
                  : pullRequest.state === 'closed'
                    ? styles.closedIcon
                    : styles.openIcon
              }
              size={20}
            />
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
                <Label variant="done">Merged</Label>
              ) : (
                <Label variant="secondary">Closed</Label>
              )}
              {pullRequest.freshness === 'stale' ? (
                <Label variant="attention" className={styles.staleLabel}>
                  <Octicon icon={AlertFillIcon} size={12} /> Stale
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
                <Octicon icon={GitCommitIcon} size={14} /> Head <code>{currentHeadSha.slice(0, 7)}</code>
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

      {/* Primary PR Navigation Tabs */}
      <nav className={styles.primaryNav} aria-label="Pull request workspace navigation">
        <Link href={`${prBase}/overview`} className={styles.activeNavLink}>
          Overview
        </Link>
        <Link
          href={
            activeRound?.activeStackId
              ? `${prBase}/rounds/${activeRound.headSha}/stack/${activeRound.activeStackId}`
              : `${prBase}/rounds/${currentHeadSha}/original`
          }
          className={styles.navLink}
        >
          <Octicon icon={DiffIcon} /> Review Stack
          {activeRound ? <CounterLabel>{activeRound.changedUnits}</CounterLabel> : null}
        </Link>
        <Link
          href={`${prBase}/rounds/${currentHeadSha}/original${
            activeRound?.activeStackId ? `?stack=${activeRound.activeStackId}` : ''
          }`}
          className={styles.navLink}
        >
          Original Diff
        </Link>
        <Link href={`${prBase}/rounds/${currentHeadSha}/compare`} className={styles.navLink}>
          Changes <CounterLabel>3</CounterLabel>
        </Link>
        <Link href={`${prBase}/rounds/${currentHeadSha}/directions`} className={styles.navLink}>
          Directions <CounterLabel>{pullRequest.openDirectionsCount || 2}</CounterLabel>
        </Link>
        <Link href={`${prBase}/rounds/${currentHeadSha}/prototype`} className={styles.navLink}>
          Staged PRs
        </Link>
      </nav>

      {/* Spec 02 Section 8: Summary Row */}
      <section className={styles.summaryRow} aria-label="Review history summary">
        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Current Head SHA</span>
          <div className={styles.metricValueSha}>
            <Octicon icon={GitCommitIcon} size={16} className={styles.commitIcon} />
            <code>{currentHeadSha}</code>
          </div>
          <span className={styles.metricSub}>{`Base SHA: ${baseSha}`}</span>
        </div>

        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Review Rounds</span>
          <span className={styles.metricValue}>{rounds.length}</span>
          <span className={styles.metricSub}>1 immutable round per Head SHA</span>
        </div>

        <div className={styles.summaryMetric}>
          <span className={styles.metricLabel}>Active Generator</span>
          <span className={styles.metricGenerator}>
            {activeRound?.activeStackGenerator ?? 'None'}
          </span>
          <span className={styles.metricSub}>
            {activeRound?.activeStackTitle ?? 'No stack revision'}
          </span>
        </div>

        <div className={styles.summaryMetricProgress}>
          <span className={styles.metricLabel}>Review Progress</span>
          <div className={styles.summaryProgressBars}>
            <div>
              <div className={styles.progressBarLabel}>
                <span>Senior review</span>
                <strong>
                  {`${pullRequest.seniorApproved}/${pullRequest.seniorTotal}`}
                </strong>
              </div>
              <ProgressBar
                progress={
                  pullRequest.seniorTotal > 0
                    ? (pullRequest.seniorApproved / pullRequest.seniorTotal) * 100
                    : 0
                }
              />
            </div>
            <div>
              <div className={styles.progressBarLabel}>
                <span>Agent checks</span>
                <strong>
                  {`${pullRequest.agentChecked}/${pullRequest.agentTotal}`}
                </strong>
              </div>
              <ProgressBar
                progress={
                  pullRequest.agentTotal > 0
                    ? (pullRequest.agentChecked / pullRequest.agentTotal) * 100
                    : 0
                }
              />
            </div>
          </div>
        </div>
      </section>

      <div className={styles.overviewGrid}>
        {/* Main Column: Review Round Timeline */}
        <div className={styles.timelineColumn}>
          <div className={styles.sectionHeader}>
            <div>
              <Heading as="h2" className={styles.sectionTitle}>
                Review Round History
              </Heading>
              <Text className={styles.sectionSubtitle}>
                Every push creates an immutable round bound to its exact Base and Head SHA. Older rounds are never rewritten.
              </Text>
            </div>
            <Link
              href={
                activeRound?.activeStackId
                  ? `${prBase}/rounds/${activeRound.headSha}/stack/${activeRound.activeStackId}`
                  : `${prBase}/rounds/${currentHeadSha}/original`
              }
            >
              <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                Enter Active Stack
              </Button>
            </Link>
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
                        {round.roundNumber === undefined ? 'Review Round' : `Round ${round.roundNumber}`}
                      </div>

                      {/* Freshness Badge - Acceptance check: current & historical rounds are visually distinct */}
                      {isCurrent ? (
                        <Label variant="success" className={styles.freshnessLabel}>
                          <Octicon icon={CheckCircleFillIcon} size={12} /> Current
                        </Label>
                      ) : isStale ? (
                        <Label variant="attention" className={styles.freshnessLabel}>
                          <Octicon icon={AlertFillIcon} size={12} /> Stale
                        </Label>
                      ) : (
                        <Label variant="secondary" className={styles.freshnessLabel}>
                          Historical
                        </Label>
                      )}

                      <span className={styles.roundShaIdentity}>
                        <Octicon icon={GitCommitIcon} size={14} className={styles.commitIcon} />
                        <span>Head: <code>{round.headSha}</code></span>
                        <span className={styles.shaDivider}>·</span>
                        <span>Base: <code>{round.baseSha}</code></span>
                      </span>
                    </div>

                    <div className={styles.roundCardActions}>
                      <Link href={roundStackHref} className={styles.linkNoUnderline}>
                        <Button size="small" variant={isCurrent ? 'primary' : 'default'}>
                          Open round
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
                      <Octicon icon={AlertFillIcon} size={16} className={styles.warningIcon} />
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
                              <Octicon icon={CommentDiscussionIcon} size={12} /> {`${round.openDirectionsCount} ${round.openDirectionsCount === 1 ? 'direction' : 'directions'}`}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className={styles.roundFooterLinks}>
                    <Link
                      href={`${prBase}/rounds/${round.headSha}/original`}
                      className={styles.roundSubLink}
                    >
                      {`Original diff at ${round.headSha.slice(0, 7)}`}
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

          <StackRevisionSwitcher
            revisions={[...fixtureStackRevisions]}
            selectedRevisionId={selectedRevisionId}
            activeRevisionId={activeRevisionId}
            canActivate
            onPreview={setSelectedRevisionId}
            onMakeActive={(revisionId) => {
              setSelectedRevisionId(revisionId)
              setActiveRevisionId(revisionId)
            }}
          />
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
                              : 'secondary'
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
                href={`${prBase}/rounds/${currentHeadSha}/compare`}
                className={styles.linkNoUnderline}
              >
                <Button block leadingVisual={GitCompareIcon}>
                  Compare review rounds
                </Button>
              </Link>
            </div>

            <div className={styles.readOnlyReassurance}>
              <Octicon icon={ShieldCheckIcon} size={14} className={styles.shieldIcon} />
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
