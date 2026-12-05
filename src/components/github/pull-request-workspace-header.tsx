'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useEffect, useRef, useState} from 'react'
import {SyncIcon as PrimerSyncIcon} from '@primer/octicons-react'
import {Button as PrimerButton} from '@primer/react'

import type {PullRequestOverviewData} from '@/fixtures/github/types'
import {
  AlertIcon,
  CheckCircleFillIcon,
  DiffIcon,
  GitCommitIcon,
  GitPullRequestIcon,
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
  const [isVersionMenuOpen, setIsVersionMenuOpen] = useState(false)
  const {pullRequest, rounds} = data
  const prBase = `/${owner}/${repo}/pulls/${number}`
  const currentRound = rounds.find((round) => round.state === 'current') ?? rounds[0]
  const selectedRound =
    rounds.find((round) => round.headSha === selectedHeadSha) ?? currentRound ?? rounds[0]
  const selectedOverviewHref = `${prBase}/overview?head=${encodeURIComponent(selectedRound.headSha)}`
  const selectedStackHref = selectedRound.activeStackId
    ? `${prBase}/rounds/${selectedRound.headSha}/stack/${selectedRound.activeStackId}`
    : `${prBase}/rounds/${selectedRound.headSha}/stack`
  const activeTab = pathname.includes('/stack/')
    ? 'stack'
    : pathname.endsWith('/directions')
      ? 'directions'
      : pathname.endsWith('/overview')
        ? 'overview'
        : null

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !versionMenuRef.current?.contains(target)) {
        setIsVersionMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isVersionMenuOpen) {
        setIsVersionMenuOpen(false)
        versionMenuRef.current?.querySelector('summary')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isVersionMenuOpen])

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
          <div className={styles.titleLine}>
            <h1 className={styles.prTitle}>{pullRequest.title}</h1>
            <span className={styles.prNumber}>{`#${number}`}</span>
          </div>
        </div>
        <div className={styles.contextActions}>
          <PrimerButton
            as="a"
            href={`/tasks/start?reviewRoundId=${encodeURIComponent(selectedRound.id)}`}
            leadingVisual={PrimerSyncIcon}
          >
            {selectedRound.activeStackId ? 'Regenerate Review Stack' : 'Generate Review Stack'}
          </PrimerButton>
          <details ref={versionMenuRef} className={styles.versionMenu} open={isVersionMenuOpen}>
            <summary
              className={styles.versionMenuTrigger}
              aria-label={`Select review version. Selected ${selectedRound.headSha.slice(0, 7)}`}
              aria-expanded={isVersionMenuOpen}
              onClick={(event) => {
                event.preventDefault()
                setIsVersionMenuOpen((isOpen) => !isOpen)
              }}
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
                    onClick={() => setIsVersionMenuOpen(false)}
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
        </div>
      </section>

      <nav className={styles.primaryNav} aria-label="Pull request workspace navigation">
        <Link
          href={selectedOverviewHref}
          prefetch
          className={activeTab === 'overview' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
        >
          Overview
        </Link>
        <Link
          href={selectedStackHref}
          prefetch
          className={activeTab === 'stack' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'stack' ? 'page' : undefined}
        >
          <DiffIcon size={16} /> Review Stack
        </Link>
        <Link
          href={`${prBase}/rounds/${selectedRound.headSha}/directions`}
          prefetch
          className={activeTab === 'directions' ? styles.activeNavLink : styles.navLink}
          aria-current={activeTab === 'directions' ? 'page' : undefined}
        >
          Directions
        </Link>
      </nav>
    </>
  )
}
