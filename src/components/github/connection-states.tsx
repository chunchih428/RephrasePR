'use client'

import Link from 'next/link'
import {
  AlertIcon,
  ArrowLeftIcon,
  Button,
  ClockIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  PlugIcon,
  ShieldCheckIcon,
  ShieldLockIcon,
  Spinner,
  SyncIcon,
  Text,
} from './ui'
import styles from './connection-states.module.css'

export function DisconnectedView() {
  return (
    <div className={styles.stateCard} role="region" aria-labelledby="disconnected-title">
      <div className={styles.iconWrapper}>
        <PlugIcon size={40} className={styles.mutedIcon} />
      </div>
      <Heading as="h2" id="disconnected-title" className={styles.stateTitle}>
        Connect repository provider
      </Heading>
      <Text className={styles.stateDescription}>
        Connect your Git repository account to import pull requests for structured, role-routed review.
      </Text>

      <div className={styles.permissionBox}>
        <div className={styles.permissionHeader}>
          <ShieldCheckIcon size={16} className={styles.successIcon} />
          <strong>Strictly read-only integration</strong>
        </div>
        <ul className={styles.permissionList}>
          <li><code>metadata:read</code> — List repositories and branch names</li>
          <li><code>pull_requests:read</code> — Read PR metadata and discussion references</li>
          <li><code>contents:read</code> — Read commit SHAs, trees, and diffs</li>
        </ul>
        <Text className={styles.noMutationNotice}>
          Review Stack never requests write permission. It cannot push commits, merge PRs, or approve PRs in the repository provider.
        </Text>
      </div>

      <div className={styles.actionRow}>
        <Button variant="primary" leadingVisual={PlugIcon} disabled title="Fixture mode active">
          Connect Git Provider (Read-only)
        </Button>
        <Link href="/repositories" className={styles.linkButton}>
          <Button variant="default">Use local fixture repositories</Button>
        </Link>
      </div>
    </div>
  )
}

export function InstallationRequiredView({orgName = 'octo-labs'}: {orgName?: string}) {
  return (
    <div className={styles.stateCard} role="region" aria-labelledby="install-title">
      <div className={styles.iconWrapper}>
        <ShieldLockIcon size={40} className={styles.attentionIcon} />
      </div>
      <div className={styles.badgeLine}>
        <Label variant="attention">Installation required</Label>
      </div>
      <Heading as="h2" id="install-title" className={styles.stateTitle}>
        Install Review Stack on {orgName}
      </Heading>
      <Text className={styles.stateDescription}>
        An organization administrator must install the Review Stack GitHub App on <strong>{orgName}</strong> before pull requests can be synchronized.
      </Text>

      <div className={styles.permissionBox}>
        <div className={styles.permissionHeader}>
          <ShieldCheckIcon size={16} className={styles.successIcon} />
          <strong>Enforced security boundary</strong>
        </div>
        <Text className={styles.noMutationNotice}>
          The GitHub App operates under minimum privilege. It cannot modify source code, alter repository settings, or write comments.
        </Text>
      </div>

      <div className={styles.actionRow}>
        <Button variant="primary" disabled title="Fixture mode active">
          Install GitHub App
        </Button>
        <Link href="/repositories" className={styles.linkButton}>
          <Button variant="default">Browse configured installations</Button>
        </Link>
      </div>
    </div>
  )
}

function LoadingSpinner() {
  return <Spinner size="small" />
}

export function EmptyRepositoryView({
  owner,
  repo,
  onCheckNewPrs,
  onAddPr,
  isChecking = false,
  checkMessage,
}: {
  owner: string
  repo: string
  onCheckNewPrs: () => void
  onAddPr?: () => void
  isChecking?: boolean
  checkMessage?: {tone: 'success' | 'danger'; text: string} | null
}) {
  return (
    <div className={styles.stateCard} role="region" aria-labelledby="empty-repo-title">
      <div className={styles.iconWrapper}>
        <GitPullRequestIcon size={40} className={styles.mutedIcon} />
      </div>
      <Heading as="h2" id="empty-repo-title" className={styles.stateTitle}>
        No pull requests found
      </Heading>
      <Text className={styles.stateDescription}>
        There are currently no open or historical pull requests imported for <strong>{owner}/{repo}</strong>.
      </Text>
      <div className={styles.actionRow}>
        <Button
          variant="primary"
          leadingVisual={isChecking ? LoadingSpinner : SyncIcon}
          disabled={isChecking}
          onClick={onCheckNewPrs}
        >
          {isChecking ? 'Checking GitHub upstream…' : 'Check for new pull requests'}
        </Button>
        {onAddPr && (
          <Button variant="default" leadingVisual={GitPullRequestIcon} onClick={onAddPr}>
            Add PR
          </Button>
        )}
        <Link href="/repositories" className={styles.linkButton}>
          <Button variant="invisible">Back to repositories</Button>
        </Link>
      </div>
      {checkMessage ? (
        <p
          className={`${styles.checkMessage} ${checkMessage.tone === 'danger' ? styles.checkMessageDanger : ''}`}
          role={checkMessage.tone === 'danger' ? 'alert' : 'status'}
        >
          {checkMessage.text}
        </p>
      ) : null}
    </div>
  )
}

export function RateLimitedView({
  resetsInMinutes = 18,
}: {
  resetsInMinutes?: number
}) {
  return (
    <div className={styles.stateCard} role="alert" aria-labelledby="rate-limit-title">
      <div className={styles.iconWrapper}>
        <ClockIcon size={40} className={styles.attentionIcon} />
      </div>
      <div className={styles.badgeLine}>
        <Label variant="attention">Degraded mode</Label>
        <Label variant="neutral">Rate limited</Label>
      </div>
      <Heading as="h2" id="rate-limit-title" className={styles.stateTitle}>
        GitHub API rate limited
      </Heading>
      <Text className={styles.stateDescription}>
        GitHub read API limits have been reached for this organization. Review Stack has switched to local cached reads to protect synchronization integrity.
      </Text>

      <div className={styles.rateLimitDetails}>
        <div className={styles.rateLimitRow}>
          <span>Mode:</span>
          <strong>Local fixture fallback (immutable)</strong>
        </div>
        <div className={styles.rateLimitRow}>
          <span>Estimated quota reset:</span>
          <strong>In {resetsInMinutes} minutes</strong>
        </div>
        <div className={styles.rateLimitRow}>
          <span>Source integrity:</span>
          <span className={styles.safeStatus}>
            <ShieldCheckIcon size={14} /> Preserved
          </span>
        </div>
      </div>

      <div className={styles.actionRow}>
        <Button variant="default" leadingVisual={SyncIcon} disabled>
          Retry synchronization
        </Button>
        <Link href="/repositories" className={styles.linkButton}>
          <Button variant="invisible">Return to repositories</Button>
        </Link>
      </div>
    </div>
  )
}

export function PrNotFoundView({
  owner,
  repo,
  number,
}: {
  owner: string
  repo: string
  number: string | number
}) {
  return (
    <div className={styles.stateCard} role="region" aria-labelledby="not-found-title">
      <div className={styles.iconWrapper}>
        <AlertIcon size={40} className={styles.dangerIcon} />
      </div>
      <Heading as="h2" id="not-found-title" className={styles.stateTitle}>
        Pull request #{number} not found
      </Heading>
      <Text className={styles.stateDescription}>
        Could not locate pull request #{number} in <strong>{owner}/{repo}</strong>. It may have been deleted, or synchronization has not imported it yet.
      </Text>
      <div className={styles.actionRow}>
        <Link href={`/${owner}/${repo}/pulls`} className={styles.linkButton}>
          <Button leadingVisual={ArrowLeftIcon}>View repository pull requests</Button>
        </Link>
      </div>
    </div>
  )
}

export function LoadingSkeletonView({label = 'Loading GitHub data…'}: {label?: string}) {
  return (
    <div className={styles.loadingContainer} role="status" aria-live="polite">
      <Spinner size="large" />
      <Text className={styles.loadingText}>{label}</Text>
      <div className={styles.skeletonRows}>
        <div className={styles.skeletonRow} />
        <div className={styles.skeletonRow} />
        <div className={styles.skeletonRow} />
      </div>
    </div>
  )
}
