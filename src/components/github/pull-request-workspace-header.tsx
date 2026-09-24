'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useEffect, useRef} from 'react'

import type {PullRequestOverviewData} from '@/fixtures/github/types'
import {
  AlertFillIcon,
  AlertIcon,
  Button,
  CheckCircleFillIcon,
  DiffIcon,
  GitCommitIcon,
  GitPullRequestIcon,
  Label,
  LinkExternalIcon,
} from './ui'
import styles from './pull-request-overview.module.css'

interface PullRequestWorkspaceHeaderProps {
  owner: string
  repo: string
  number: string
  data: PullRequestOverviewData
  selectedHeadSha?: string
}

export function PullRequestWorkspaceHeader({
  owner,
  repo,
  number,
  data,
  selectedHeadSha,
}: PullRequestWorkspaceHeaderProps) {
  const pathname = usePathname() ?? ''
  const versionMenuRef = useRef<HTMLDetailsElement>(null)
  const {pullRequest, rounds, currentHeadSha} = data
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
  const activeTab = pathname.includes('/stack/')
    ? 'stack'
    : pathname.endsWith('/original')
      ? 'diff'
      : pathname.endsWith('/directions')
        ? 'directions'
        : pathname.endsWith('/overview')
          ? 'overview'
          : null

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

  return (
    <>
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
              <h1 className={styles.prTitle}>{pullRequest.title}</h1>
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
            Review Stack <strong>{selectedRound.activeStackTitle ?? 'None'}</strong>
          </span>
          <span className={styles.versionContextDivider} aria-hidden="true">·</span>
          <span>{`${selectedRound.openDirectionsCount} open directions`}</span>
        </div>
      </section>

      <nav className={styles.primaryNav} aria-label="Pull request workspace navigation">
        <Link
          href={selectedOverviewHref}
          className={activeTab === 'overview' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
        >
          Overview
        </Link>
        <Link
          href={selectedStackHref}
          className={activeTab === 'stack' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'stack' ? 'page' : undefined}
        >
          <DiffIcon size={16} /> Review Stack
        </Link>
        <Link
          href={selectedOriginalHref}
          className={activeTab === 'diff' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'diff' ? 'page' : undefined}
          title="Source diff for this Head SHA, equivalent to the original GitHub PR diff"
        >
          PR Diff
        </Link>
        <Link
          href={`${prBase}/rounds/${selectedRound.headSha}/directions`}
          className={activeTab === 'directions' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'directions' ? 'page' : undefined}
        >
          Directions
        </Link>
      </nav>
    </>
  )
}
