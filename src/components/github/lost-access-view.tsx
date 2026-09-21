'use client'

import {
  AlertFillIcon,
  ArrowLeftIcon,
  LockIcon,
  ShieldLockIcon,
} from '@primer/octicons-react'
import {Button, Heading, Label, Text} from '@primer/react'
import Link from 'next/link'

import {Octicon} from '@/components/octicon'
import styles from './lost-access-view.module.css'

interface LostAccessViewProps {
  owner: string
  repo: string
  pullNumber?: number
  revokedAt?: string
  reason?: string
  helpText?: string
}

/**
 * Crucial security gate:
 * When repository access is revoked or denied, Review Stack MUST NEVER
 * render any cached source code, diff lines, commit titles, commit summaries,
 * or discussion comments.
 */
export function LostAccessView({
  owner,
  repo,
  pullNumber,
  revokedAt = '2026-09-21T09:00:00.000Z',
  reason = 'Repository collaborator access was revoked or OAuth session expired.',
  helpText = 'In compliance with Review Stack security policy, all cached source files, commit summaries, diffs, and review discussions have been scrubbed and blocked.',
}: LostAccessViewProps) {
  return (
    <div
      className={styles.container}
      role="alert"
      aria-labelledby="lost-access-heading"
      aria-describedby="lost-access-body"
    >
      <div className={styles.alertCard}>
        <div className={styles.iconCircle} aria-hidden="true">
          <Octicon icon={ShieldLockIcon} size={32} className={styles.dangerIcon} />
        </div>

        <div className={styles.header}>
          <div className={styles.badgeRow}>
            <Label variant="danger">Access denied</Label>
            <span className={styles.securityTag}>Security policy gate</span>
          </div>
          <Heading as="h1" id="lost-access-heading" className={styles.title}>
            Repository access revoked
          </Heading>
          <Text className={styles.repoTarget}>
            Target: <code>{owner}/{repo}</code> {pullNumber ? `· PR #${pullNumber}` : ''}
          </Text>
        </div>

        <div id="lost-access-body" className={styles.content}>
          <div className={styles.policyNotice}>
            <div className={styles.noticeHeader}>
              <Octicon icon={LockIcon} size={16} />
              <strong>Zero-knowledge lockdown</strong>
            </div>
            <p className={styles.noticeText}>{helpText}</p>
          </div>

          <dl className={styles.auditDetails}>
            <div className={styles.detailRow}>
              <dt>Status reason:</dt>
              <dd>{reason}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Enforcement timestamp:</dt>
              <dd><code>{revokedAt}</code></dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Data scrubbing status:</dt>
              <dd>
                <span className={styles.scrubbedBadge}>
                  <Octicon icon={AlertFillIcon} size={12} />
                  Cached source, commit summaries, and discussions purged
                </span>
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.actions}>
          <Link href="/repositories" className={styles.backLink}>
            <Button leadingVisual={ArrowLeftIcon}>Return to repositories</Button>
          </Link>
          <Button variant="default" disabled title="Re-authentication is not permitted in fixture mode">
            Re-authenticate (Read-only)
          </Button>
        </div>
      </div>
    </div>
  )
}
