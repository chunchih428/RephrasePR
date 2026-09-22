'use client'

import Link from 'next/link'
import {useMemo, useState} from 'react'

import {
  defaultPullRequests,
  defaultRepositories,
} from '@/fixtures/github/fixtures'
import type {
  GitHubConnectionState,
  GitHubInstallation,
  GitHubRepository,
} from '@/fixtures/github/types'
import {
  DisconnectedView,
  InstallationRequiredView,
  LoadingSkeletonView,
  RateLimitedView,
} from './connection-states'
import {ConnectionStatusBanner} from './connection-status-banner'
import {LostAccessView} from './lost-access-view'
import {MirrorModal} from './mirror-modal'
import {
  Button,
  ClockIcon,
  DiffIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  LockIcon,
  MirrorIcon,
  RepoIcon,
  SearchIcon,
  ShieldCheckIcon,
  Text,
  TextInput,
} from './ui'
import styles from './repositories-view.module.css'

interface RepositoriesViewProps {
  initialState?: GitHubConnectionState
  repositories?: GitHubRepository[]
  installations?: GitHubInstallation[]
}

export function RepositoriesView({
  initialState = 'connected',
  repositories = defaultRepositories,
}: RepositoriesViewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [searchQuery, setSearchQuery] = useState('')
  const [repoList, setRepoList] = useState<GitHubRepository[]>(repositories)
  const [isMirrorModalOpen, setIsMirrorModalOpen] = useState<boolean>(false)

  // Automated background cache maintenance (silent trigger)
  const autoPruneCacheTrigger = () => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem('review-stack:last-auto-prune', new Date().toISOString())
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  const handleMirrorSuccess = (repoFullName: string, referencedPrNumber: number) => {
    // Silently trigger background cache cleanup
    autoPruneCacheTrigger()

    setRepoList((prev) => {
      const found = prev.find((r) => r.fullName === repoFullName)
      const prTitle =
        defaultPullRequests[repoFullName]?.find((p) => p.number === referencedPrNumber)?.title ??
        'Referenced Target PR'
      if (found) {
        const updated: GitHubRepository = {
          ...found,
          isMirror: true,
          mirrorType: 'virtual-blobless',
          localMirrorSize: '120 KB',
          upstreamSizeEstimated: '1.4 GB',
          storageSavingsPercent: 99.9,
          referencedPrNumber,
          referencedPrTitle: prTitle,
          lastSyncedAt: new Date().toISOString(),
        }
        return [updated, ...prev.filter((r) => r.fullName !== repoFullName)]
      }
      return prev
    })
  }

  const filteredRepositories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return repoList
    return repoList.filter((repo) => {
      return (
        repo.fullName.toLowerCase().includes(query) ||
        repo.description.toLowerCase().includes(query)
      )
    })
  }, [repoList, searchQuery])

  return (
    <div className={`page-width ${styles.page}`}>
      <ConnectionStatusBanner
        activeState={connectionState}
        onStateChange={setConnectionState}
      />

      {connectionState === 'disconnected' ? (
        <DisconnectedView />
      ) : connectionState === 'installation-required' ? (
        <InstallationRequiredView orgName="octo-labs" />
      ) : connectionState === 'access-denied' ? (
        <LostAccessView
          owner="octo-labs"
          repo="checkout-platform"
          reason="Repository collaborator access expired or was revoked by the organization administrator."
        />
      ) : connectionState === 'rate-limited' ? (
        <RateLimitedView resetsInMinutes={14} />
      ) : connectionState === 'loading' ? (
        <LoadingSkeletonView label="Loading connected repositories…" />
      ) : connectionState === 'empty' || repositories.length === 0 ? (
        <div className={styles.emptyStateCard}>
          <RepoIcon size={44} className={styles.mutedIcon} />
          <Heading as="h2" className={styles.emptyTitle}>
            No repositories found
          </Heading>
          <Text className={styles.emptyText}>
            No repositories match your active installations or filter criteria.
          </Text>
          <Button onClick={() => setConnectionState('connected')}>
            Show fixture repositories
          </Button>
        </div>
      ) : (
        <>
          <section className={styles.headerRow}>
            <div>
              <Text className={styles.eyebrow}>
                <ShieldCheckIcon size={14} className={styles.shieldIcon} /> GitHub integration · Read-only
              </Text>
              <div className={styles.titleRow}>
                <Heading as="h1" className={styles.title}>
                  Connected repositories
                </Heading>
                <span className={styles.repoCountBadge} aria-label={`${filteredRepositories.length} repositories`}>
                  {filteredRepositories.length}
                </span>
              </div>
              <Text className={styles.subtitle}>
                Select a repository to inspect pull requests and immutable review rounds.
              </Text>
            </div>

            <Button
              variant="primary"
              leadingVisual={MirrorIcon}
              onClick={() => setIsMirrorModalOpen(true)}
            >
              + One-click Mirror Target Repo
            </Button>
          </section>

          <section className={styles.controlsBar} aria-label="Repository search">
            <TextInput
              aria-label="Search repositories"
              leadingVisual={SearchIcon}
              placeholder="Find a repository…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </section>

          <div className={styles.repoList} role="feed" aria-label="Repository list">
            {filteredRepositories.length === 0 ? (
              <div className={styles.noMatchCard}>
                <Text>No repositories matched &ldquo;{searchQuery}&rdquo;</Text>
                <Button size="small" onClick={() => setSearchQuery('')}>Clear search</Button>
              </div>
            ) : (
              filteredRepositories.map((repo) => (
                <article key={repo.id} className={styles.repoCard}>
                  <div className={styles.repoCardHeader}>
                    <div className={styles.repoCardTitleLine}>
                      <RepoIcon size={18} className={styles.repoIcon} />
                      <Link
                        href={`/${repo.owner}/${repo.name}/pulls`}
                        className={styles.repoNameLink}
                      >
                        <strong>{repo.owner}</strong> / <span className={styles.repoName}>{repo.name}</span>
                      </Link>
                      <Label variant="neutral" className={styles.visibilityLabel}>
                        {repo.visibility === 'private' ? (
                          <>
                            <LockIcon size={12} /> Private
                          </>
                        ) : (
                          'Public'
                        )}
                      </Label>
                      {repo.isMirror && (
                        <Label variant="accent" className={styles.mirrorLabel}>
                          <MirrorIcon size={12} /> Target Mirror
                        </Label>
                      )}
                      {repo.mirrorType === 'virtual-blobless' && (
                        <Label variant="success" className={styles.bloblessLabel}>
                          {`⚡ Blobless ${repo.localMirrorSize ?? '240 KB'}`}
                        </Label>
                      )}
                      {repo.syncStatus === 'rate-limited' ? (
                        <Label variant="attention">Rate limited</Label>
                      ) : (
                        <Label variant="success">Synced</Label>
                      )}
                    </div>

                    <Link href={`/${repo.owner}/${repo.name}/pulls`} className={styles.cardActionLink}>
                      <Button size="small">View pull requests</Button>
                    </Link>
                  </div>

                  <p className={styles.repoDescription}>{repo.description}</p>

                  {repo.isMirror && repo.mirrorTargetUrl && (
                    <div className={styles.mirrorTargetBanner}>
                      <MirrorIcon size={13} className={styles.mirrorTargetIcon} />
                      <span className={styles.mirrorTargetText}>
                        Target mirror: <code>{repo.mirrorTargetUrl}</code>
                      </span>
                      <span className={styles.mirrorBadgePill}>Read-only replica</span>
                    </div>
                  )}

                  {repo.referencedPrNumber && (
                    <div className={styles.activePrReferenceCard}>
                      <div className={styles.activePrRefHeader}>
                        <span className={styles.activePrRefBadge}>📌 Referenced Target PR</span>
                        <span className={styles.activePrRefTitle}>
                          {`PR #${repo.referencedPrNumber}: ${repo.referencedPrTitle}`}
                        </span>
                      </div>
                      <Link href={`/${repo.owner}/${repo.name}/pulls/${repo.referencedPrNumber}/overview`}>
                        <Button size="small" variant="primary" leadingVisual={DiffIcon}>
                          {`Open PR #${repo.referencedPrNumber} Overview & Review Stack`}
                        </Button>
                      </Link>
                    </div>
                  )}

                  <div className={styles.repoCardFooter}>
                    <div className={styles.repoMetadataGroup}>
                      <span className={styles.metaItem}>
                        <GitPullRequestIcon size={14} />
                        <strong>{repo.openPullRequestCount}</strong> open PRs
                      </span>
                      <span className={styles.metaDivider}>·</span>
                      <span className={styles.metaItem}>
                        <DiffIcon size={14} />
                        <strong>{repo.activeReviewStackCount}</strong> active stacks
                      </span>
                      <span className={styles.metaDivider}>·</span>
                      <span className={styles.metaItem}>
                        <ClockIcon size={14} />
                        Synced 15m ago
                      </span>
                    </div>

                    <span className={styles.branchTag}>
                      default: <code>{repo.defaultBranch}</code>
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>

          <footer className={styles.footerNote}>
            <ShieldCheckIcon size={16} className={styles.shieldIcon} />
            <Text>
              Review Stack synchronizes repository metadata without modifying source repositories. No push, merge, or write operations are ever executed.
            </Text>
          </footer>
        </>
      )}

      <MirrorModal
        isOpen={isMirrorModalOpen}
        onClose={() => setIsMirrorModalOpen(false)}
        onMirrorSuccess={handleMirrorSuccess}
      />
    </div>
  )
}
