'use client'

import Link from 'next/link'
import {useState, useRef, useEffect} from 'react'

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
import {
  AlertFillIcon,
  AlertIcon,
  ArrowRightIcon,
  Button,
  CheckCircleFillIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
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
  const [selectedRoundHeadSha, setSelectedRoundHeadSha] = useState<string | null>(null)

  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isDropdownOpen])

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
  const effectiveSelectedHeadSha = selectedRoundHeadSha ?? activeRound?.headSha ?? currentHeadSha
  const selectedRound = rounds.find((r) => r.headSha === effectiveSelectedHeadSha) ?? activeRound ?? rounds[0]

  const currentRoundIndex = rounds.findIndex((r) => r.headSha === selectedRound?.headSha)
  const handlePrevRound = () => {
    if (currentRoundIndex < rounds.length - 1) {
      setSelectedRoundHeadSha(rounds[currentRoundIndex + 1].headSha)
    }
  }
  const handleNextRound = () => {
    if (currentRoundIndex > 0) {
      setSelectedRoundHeadSha(rounds[currentRoundIndex - 1].headSha)
    }
  }

  return (
    <div className={`page-width ${styles.page}`}>
      {connectionState !== 'connected' && (
        <ConnectionStatusBanner
          activeState={connectionState}
          onStateChange={setConnectionState}
        />
      )}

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
          <DiffIcon size={16} /> Review Stack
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
        <div className={styles.summaryMetric} title={`Head: ${currentHeadSha}\nBase: ${baseSha}`}>
          <span className={styles.metricLabel}>Current Head SHA</span>
          <div className={styles.metricValueSha}>
            <GitCommitIcon size={16} className={styles.commitIcon} />
            <code>{currentHeadSha.slice(0, 7)}</code>
          </div>
          <span className={styles.metricSub}>{`Base SHA: ${baseSha.slice(0, 7)}`}</span>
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
                variant="success"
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
                variant="accent"
              />
            </div>
          </div>
        </div>
      </section>

      <div className={styles.overviewGrid}>
        {/* Main Column: Review Round Timeline */}
        <div className={styles.timelineColumn}>
          {/* GitHub-style Revision Stepper & Fixed-Height Dropdown Selector */}
          <section className={styles.headShaSwitcherCard} aria-label="Review round head sha switcher">
            <div className={styles.switcherHeader}>
              <div>
                <Heading as="h2" className={styles.switcherTitle}>
                  Round &amp; Head SHA Switcher
                </Heading>
                <Text className={styles.switcherSubtitle}>
                  固定高度選單與快速步進切換，檢視對應之 Review Directions 與 Rephrased Commits 審查鏈。
                </Text>
              </div>
            </div>

            {/* Stepper Toolbar with Fixed-Height Dropdown */}
            <div className={styles.stepperContainer} ref={dropdownRef}>
              <div className={styles.stepperGroup}>
                <button
                  type="button"
                  className={styles.stepperBtn}
                  onClick={handlePrevRound}
                  disabled={currentRoundIndex >= rounds.length - 1}
                  title="切換至前一輪 (Older Round)"
                  aria-label="Previous round"
                >
                  <ChevronLeftIcon size={14} /> Prev
                </button>

                <button
                  type="button"
                  className={`${styles.dropdownTriggerBtn} ${isDropdownOpen ? styles.dropdownTriggerActive : ''}`}
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={isDropdownOpen}
                >
                  <GitCommitIcon size={14} className={styles.triggerIcon} />
                  <span className={styles.triggerMainText}>
                    {`Round ${selectedRound.roundNumber} of ${rounds.length}: `}
                    <code>{selectedRound.headSha.slice(0, 7)}</code>
                  </span>
                  <Label
                    variant={
                      selectedRound.state === 'current'
                        ? 'success'
                        : selectedRound.state === 'stale'
                          ? 'attention'
                          : 'neutral'
                    }
                  >
                    {selectedRound.state === 'current' ? 'Current' : selectedRound.state === 'stale' ? 'Stale' : 'Historical'}
                  </Label>
                  <ChevronDownIcon
                    size={14}
                    className={`${styles.dropdownChevron} ${isDropdownOpen ? styles.dropdownChevronOpen : ''}`}
                  />
                </button>

                <button
                  type="button"
                  className={styles.stepperBtn}
                  onClick={handleNextRound}
                  disabled={currentRoundIndex <= 0}
                  title="切換至下一輪 (Newer Round)"
                  aria-label="Next round"
                >
                  Next <ChevronRightIcon size={14} />
                </button>
              </div>

              {/* Floating Dropdown Menu Panel (Fixed Height & Scrollable for 10+ rounds) */}
              <div
                className={`${styles.dropdownMenu} ${isDropdownOpen ? styles.dropdownMenuOpen : styles.dropdownMenuClosed}`}
                role="tablist"
                aria-label="Review round head sha tabs"
              >
                <div className={styles.dropdownHeader}>
                  <div className={styles.dropdownHeaderTitle}>
                    <GitCommitIcon size={14} />
                    <span>{`Review Rounds (${rounds.length})`}</span>
                  </div>
                  <span className={styles.dropdownHeaderHint}>固定高度捲動選單</span>
                </div>

                <div className={styles.dropdownScrollList}>
                  {rounds.map((round) => {
                    const isSelected = round.headSha === selectedRound.headSha
                    const isCurrent = round.state === 'current'
                    const isStale = round.state === 'stale'
                    return (
                      <button
                        key={round.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className={`${styles.dropdownItem} ${
                          isCurrent ? styles.currentRoundCard : isStale ? styles.staleRoundCard : styles.historicalRoundCard
                        } ${isSelected ? styles.dropdownItemSelected : ''}`}
                        onClick={() => {
                          setSelectedRoundHeadSha(round.headSha)
                          setIsDropdownOpen(false)
                        }}
                      >
                        <div className={styles.dropdownItemTop}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '6px'}}>
                            {isSelected ? (
                              <CheckIcon size={14} className={styles.selectedCheckIcon} />
                            ) : (
                              <div style={{width: 14}} />
                            )}
                            <strong className={styles.dropdownRoundTitle}>{`Round ${round.roundNumber}`}</strong>
                            <code className={styles.tabShaCode}>{round.headSha.slice(0, 7)}</code>
                          </div>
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
                        </div>

                        <div className={styles.dropdownItemShaLine} title={`Head: ${round.headSha}\nBase: ${round.baseSha}`}>
                          <span>Head: <code>{round.headSha.slice(0, 7)}</code></span>
                          <span className={styles.shaDivider}>·</span>
                          <span>Base: <code>{round.baseSha.slice(0, 7)}</code></span>
                        </div>

                        {round.commitMessage && (
                          <p className={styles.dropdownItemMessage}>
                            {round.commitMessage}
                          </p>
                        )}

                        <div className={styles.dropdownItemMetrics}>
                          {round.addedUnits > 0 ? (
                            <span className={styles.unitAdded}>{`+${round.addedUnits} added`}</span>
                          ) : null}
                          {round.changedUnits > 0 ? (
                            <span className={styles.unitChanged}>{`${round.changedUnits} changed`}</span>
                          ) : null}
                          {(round.directions?.length ?? round.openDirectionsCount) > 0 ? (
                            <span className={styles.tabDirectionsBadge}>
                              <CommentDiscussionIcon size={12} /> {round.directions?.length ?? round.openDirectionsCount} dir
                            </span>
                          ) : null}
                          {(round.rephrasedCommits?.length ?? 0) > 0 ? (
                            <span className={styles.tabCommitsBadge}>
                              <DiffIcon size={12} /> {round.rephrasedCommits?.length} rephrased
                            </span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Selected Round Workspace Panel */}
            <div className={styles.selectedRoundPanel}>
              <div className={styles.selectedHeadBar}>
                <div className={styles.selectedHeadMeta} title={`Head: ${selectedRound.headSha}\nBase: ${selectedRound.baseSha}`}>
                  <div className={styles.selectedTitleRow}>
                    <strong className={styles.selectedRoundTitle}>Round {selectedRound.roundNumber}</strong>
                    <span className={styles.selectedShaDisplay}>
                      Head: <code>{selectedRound.headSha.slice(0, 7)}</code>
                    </span>
                    <span className={styles.selectedBaseDisplay}>
                      Base: <code>{selectedRound.baseSha.slice(0, 7)}</code>
                    </span>
                    {selectedRound.state === 'current' ? (
                      <Label variant="success">Current</Label>
                    ) : selectedRound.state === 'stale' ? (
                      <Label variant="attention">Stale</Label>
                    ) : (
                      <Label variant="neutral">Historical</Label>
                    )}
                  </div>
                  {selectedRound.commitMessage && (
                    <p className={styles.selectedMessage}>
                      <strong>Commit:</strong> &ldquo;{selectedRound.commitMessage}&rdquo;
                      <span className={styles.selectedAuthorTime}>
                        {' '}— {selectedRound.author} · {new Date(selectedRound.committedAt).toLocaleDateString()}
                      </span>
                    </p>
                  )}
                </div>

                <div className={styles.selectedActions}>
                  <Link
                    href={
                      selectedRound.activeStackId
                        ? `${prBase}/rounds/${selectedRound.headSha}/stack/${selectedRound.activeStackId}`
                        : `${prBase}/rounds/${selectedRound.headSha}/original`
                    }
                  >
                    <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                      Review Stack
                    </Button>
                  </Link>
                  <Link href={`${prBase}/rounds/${selectedRound.headSha}/original`}>
                    <Button size="small">Original Diff</Button>
                  </Link>
                  <Link href={`${prBase}/rounds/${selectedRound.headSha}/compare`}>
                    <Button size="small">Compare</Button>
                  </Link>
                </div>
              </div>

              {selectedRound.staleReason ? (
                <div className={styles.staleNoticeBox} role="alert">
                  <AlertFillIcon size={16} className={styles.warningIcon} />
                  <div>
                    <strong>Review Stack stale:</strong> {selectedRound.staleReason}
                  </div>
                </div>
              ) : null}

              <div className={styles.selectedProgressGrid}>
                <div className={styles.selectedProgressItem}>
                  <div className={styles.progressBarLabel}>
                    <span>Senior Review</span>
                    <strong>{`${selectedRound.seniorApproved}/${selectedRound.seniorTotal}`}</strong>
                  </div>
                  <ProgressBar
                    progress={
                      selectedRound.seniorTotal > 0
                        ? (selectedRound.seniorApproved / selectedRound.seniorTotal) * 100
                        : 0
                    }
                    variant="success"
                    aria-label={`Senior review: ${selectedRound.seniorApproved} of ${selectedRound.seniorTotal} approved`}
                  />
                </div>

                <div className={styles.selectedProgressItem}>
                  <div className={styles.progressBarLabel}>
                    <span>Agent Checks</span>
                    <strong>{`${selectedRound.agentChecked}/${selectedRound.agentTotal}`}</strong>
                  </div>
                  <ProgressBar
                    progress={
                      selectedRound.agentTotal > 0
                        ? (selectedRound.agentChecked / selectedRound.agentTotal) * 100
                        : 0
                    }
                    variant="accent"
                    aria-label={`Agent checks: ${selectedRound.agentChecked} of ${selectedRound.agentTotal} passed`}
                  />
                </div>
              </div>

              {/* GitHub-style Review Directions Callout */}
              {selectedRound.directions && selectedRound.directions.length > 0 ? (
                <div className={styles.directionsCallout}>
                  <div className={styles.directionsCalloutHeader}>
                    <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                      <CommentDiscussionIcon size={16} className={styles.directionsIcon} />
                      <strong className={styles.directionsCalloutTitle}>Review Directions</strong>
                      <CounterLabel>{selectedRound.directions.length}</CounterLabel>
                    </div>
                  </div>
                  <div className={styles.directionsList}>
                    {selectedRound.directions.map((dir) => (
                      <div key={dir.id} className={`${styles.directionCard} ${styles[`dir-${dir.status}`]}`}>
                        <div className={styles.directionCardHeader}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <Label variant={dir.status === 'open' ? 'attention' : 'success'}>
                              {dir.status === 'open' ? 'Open Direction' : 'Resolved'}
                            </Label>
                            <Label variant={dir.severity === 'high' ? 'danger' : dir.severity === 'medium' ? 'attention' : 'neutral'}>
                              {dir.severity.toUpperCase()} Priority
                            </Label>
                          </div>
                          {dir.reviewer && (
                            <span className={styles.directionReviewer}>
                              Reviewer: <strong>{dir.reviewer}</strong>
                            </span>
                          )}
                        </div>
                        <strong className={styles.directionCardTitle}>{dir.title}</strong>
                        {dir.description && <p className={styles.directionCardDesc}>{dir.description}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              ) : selectedRound.openDirectionsCount > 0 ? (
                <div className={styles.directionsCallout}>
                  <div className={styles.directionsCalloutHeader}>
                    <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                      <CommentDiscussionIcon size={16} className={styles.directionsIcon} />
                      <strong className={styles.directionsCalloutTitle}>Review Directions</strong>
                      <CounterLabel>{selectedRound.openDirectionsCount}</CounterLabel>
                    </div>
                  </div>
                  <p className={styles.directionCardDesc}>
                    {selectedRound.openDirectionsCount} review direction(s) open for this round.
                  </p>
                </div>
              ) : null}

              {/* GitHub Commit Timeline Style: Rephrased Commits (Review Stack) */}
              <div className={styles.reviewStackContainer}>
                <div className={styles.reviewStackHeader}>
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <DiffIcon size={16} className={styles.treeSectionIcon} />
                    <strong className={styles.treeSectionTitle}>Rephrased Commits (Review Stack)</strong>
                    <CounterLabel>
                      {selectedRound.rephrasedCommits?.length ?? selectedRound.changedUnits ?? 0}
                    </CounterLabel>
                  </div>
                  {selectedRound.activeStackId && (
                    <Link
                      href={`${prBase}/rounds/${selectedRound.headSha}/stack/${selectedRound.activeStackId}`}
                      className={styles.linkNoUnderline}
                    >
                      <Button size="small" variant="primary" trailingVisual={ArrowRightIcon}>
                        開啟完整 Review Stack
                      </Button>
                    </Link>
                  )}
                </div>

                {selectedRound.rephrasedCommits && selectedRound.rephrasedCommits.length > 0 ? (
                  <div className={styles.timelineStepper}>
                    {selectedRound.rephrasedCommits.map((c) => {
                      const isApproved = c.status === 'senior-approved'
                      const isChecked = c.status === 'agent-checked'
                      return (
                        <div key={c.id} className={styles.timelineStepRow}>
                          <div
                            className={`${styles.timelineStepNode} ${
                              isApproved
                                ? styles.nodeApproved
                                : isChecked
                                  ? styles.nodeChecked
                                  : styles.nodePending
                            }`}
                          >
                            {isApproved ? '✓' : c.sequence}
                          </div>

                          <div className={styles.rephrasedCommitHeader}>
                            <div className={styles.commitBadgeRow}>
                              <span className={styles.commitSequenceBadge}>
                                {`[${c.sequence}/${selectedRound.rephrasedCommits!.length}]`}
                              </span>
                              <Label variant={c.level === 'high' ? 'danger' : 'accent'}>
                                {c.level === 'high' ? 'High Risk' : 'Low Risk'}
                              </Label>
                              <Label
                                variant={
                                  isApproved
                                    ? 'success'
                                    : isChecked
                                      ? 'accent'
                                      : c.status === 'draft'
                                        ? 'neutral'
                                        : 'attention'
                                }
                              >
                                {isApproved
                                  ? 'Senior Approved'
                                  : isChecked
                                    ? 'Agent Checked'
                                    : c.status === 'draft'
                                      ? 'Draft'
                                      : 'Pending Approval'}
                              </Label>
                            </div>
                            {(c.linesAdded !== undefined || c.linesDeleted !== undefined) && (
                              <span className={styles.commitLinesBadge}>
                                <span className={styles.linesAdded}>{`+${c.linesAdded ?? 0}`}</span>{' '}
                                <span className={styles.linesDeleted}>{`-${c.linesDeleted ?? 0}`}</span>
                              </span>
                            )}
                          </div>
                          <strong className={styles.rephrasedCommitTitle}>{c.title}</strong>
                          {c.purpose && <p className={styles.rephrasedCommitPurpose}>{c.purpose}</p>}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className={styles.emptyTreeNote}>
                    <GitCommitIcon size={14} />
                    <span>
                      {selectedRound.activeStackTitle
                        ? `${selectedRound.activeStackTitle} · ${selectedRound.activeStackGenerator ?? 'Local Codex'}`
                        : '此輪次尚無發布之 Rephrased Commits。'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Collapsible All Rounds Historical Timeline */}
          <details className={styles.allRoundsCollapsible}>
            <summary className={styles.allRoundsSummary}>
              <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                <GitCommitIcon size={16} />
                <Heading as="h2" className={styles.sectionTitle} style={{fontSize: '14px', margin: 0}}>
                  Review Round History (All {rounds.length} rounds)
                </Heading>
              </div>
              <span className={styles.treeFoldHint}>點擊展開歷史時間軸全貌</span>
            </summary>
            <div className={styles.allRoundsBody}>
              <Text className={styles.sectionSubtitle} style={{marginBottom: '12px', display: 'block'}}>
                Every push creates an immutable round bound to its exact Base and Head SHA. Older rounds are never rewritten.
              </Text>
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

                          <span className={styles.roundShaIdentity} title={`Head: ${round.headSha}\nBase: ${round.baseSha}`}>
                            <GitCommitIcon size={14} className={styles.commitIcon} />
                            <span>Head: <code>{round.headSha.slice(0, 7)}</code></span>
                            <span className={styles.shaDivider}>·</span>
                            <span>Base: <code>{round.baseSha.slice(0, 7)}</code></span>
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

                      <div className={styles.roundMetaGrid}>
                        <div className={styles.metaCell}>
                          <span className={styles.cellLabel}>Active Stack Revision:</span>
                          <strong className={styles.cellValue}>
                            {round.activeStackTitle ?? 'No active stack revision'}
                          </strong>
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
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          </details>

          <details className={styles.advancedRevisionsWrapper}>
            <summary className={styles.advancedRevisionsSummary}>
              <span className={styles.advancedRevisionsTitle}>Stack Revisions &amp; Producers</span>
              <CounterLabel>{fixtureStackRevisions.length}</CounterLabel>
            </summary>
            <div className={styles.advancedRevisionsBody}>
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
          </details>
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
              <div className={styles.emptyAttentionRow}>
                <CheckCircleFillIcon size={14} className={styles.emptyAttentionIcon} />
                <Text className={styles.emptyAttention}>No blocking items or pending escalations.</Text>
              </div>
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
                href={`${prBase}/rounds/${currentHeadSha}/compare`}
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
