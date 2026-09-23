'use client'

import Link from 'next/link'
import {useMemo, useState, useSyncExternalStore} from 'react'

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
import {DisconnectModal} from './disconnect-modal'
import {LostAccessView} from './lost-access-view'
import {MirrorModal} from './mirror-modal'
import {
  Button,
  CheckCircleFillIcon,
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

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('storage', callback)
  window.addEventListener('review-stack:storage-change', callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener('review-stack:storage-change', callback)
  }
}

function getCustomReposSnapshot(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '[]'
  return window.sessionStorage.getItem('review-stack:custom-repositories') ?? '[]'
}

function getCustomReposServerSnapshot(): string {
  return '[]'
}

function getDisconnectedFixturesSnapshot(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '[]'
  return window.sessionStorage.getItem('review-stack:disconnected-fixtures') ?? '[]'
}

function getDisconnectedFixturesServerSnapshot(): string {
  return '[]'
}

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
  const [repoToDisconnect, setRepoToDisconnect] = useState<GitHubRepository | null>(null)
  const [successNotification, setSuccessNotification] = useState<{repo: string; pr: number} | null>(null)
  const [disconnectNotification, setDisconnectNotification] = useState<string | null>(null)

  const customReposJson = useSyncExternalStore(
    subscribeStorage,
    getCustomReposSnapshot,
    getCustomReposServerSnapshot,
  )

  const disconnectedFixturesJson = useSyncExternalStore(
    subscribeStorage,
    getDisconnectedFixturesSnapshot,
    getDisconnectedFixturesServerSnapshot,
  )

  const customRepos = useMemo<GitHubRepository[]>(() => {
    try {
      const parsed = JSON.parse(customReposJson) as GitHubRepository[]
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }, [customReposJson])

  const disconnectedFixtures = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(disconnectedFixturesJson) as string[]
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }, [disconnectedFixturesJson])

  const combinedRepositories = useMemo(() => {
    const disconnectedSet = new Set(disconnectedFixtures.map((s) => s.toLowerCase()))
    const existingNames = new Set(repoList.map((r) => r.fullName.toLowerCase()))
    const additional = customRepos.filter((r) => !existingNames.has(r.fullName.toLowerCase()))
    const all = [...additional, ...repoList]
    return all.filter((r) => !disconnectedSet.has(r.fullName.toLowerCase()))
  }, [repoList, customRepos, disconnectedFixtures])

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

  const handleMirrorSuccess = (repoFullName: string, referencedPrNumber = 1) => {
    // Silently trigger background cache cleanup
    autoPruneCacheTrigger()
    setSuccessNotification({repo: repoFullName, pr: referencedPrNumber})
    setDisconnectNotification(null)

    // If previously disconnected fixture, remove from disconnected fixtures
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const currentDisconnectedJson = window.sessionStorage.getItem('review-stack:disconnected-fixtures')
        if (currentDisconnectedJson) {
          const currentDisconnected = JSON.parse(currentDisconnectedJson)
          if (Array.isArray(currentDisconnected)) {
            const updated = currentDisconnected.filter((s: string) => s.toLowerCase() !== repoFullName.toLowerCase())
            window.sessionStorage.setItem('review-stack:disconnected-fixtures', JSON.stringify(updated))
          }
        }
      }
    } catch {}

    setRepoList((prev) => {
      const found = prev.find((r) => r.fullName.toLowerCase() === repoFullName.toLowerCase())
      const prTitle =
        defaultPullRequests[repoFullName]?.find((p) => p.number === referencedPrNumber)?.title ??
        `Referenced Target PR #${referencedPrNumber}`

      let updatedList: GitHubRepository[]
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
        updatedList = [updated, ...prev.filter((r) => r.fullName.toLowerCase() !== repoFullName.toLowerCase())]
      } else {
        const parts = repoFullName.split('/').map((s) => s.trim()).filter(Boolean)
        const owner = parts[0] ?? 'onnxruntime'
        const name = parts[1] ?? parts[0]
        const fullName = `${owner}/${name}`
        const newRepo: GitHubRepository = {
          id: Date.now(),
          owner,
          name,
          fullName,
          description: `Blobless virtual mirror of ${fullName} for PR #${referencedPrNumber} review analysis.`,
          visibility: 'public',
          defaultBranch: 'main',
          openPullRequestCount: 1,
          activeReviewStackCount: 1,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'synced',
          installationId: 8839201,
          isMirror: true,
          mirrorTargetUrl: `https://github.com/${repoFullName}`,
          upstreamBranch: 'main',
          lastMirrorSyncAt: new Date().toISOString(),
          mirrorHealth: 'healthy',
          mirrorType: 'virtual-blobless',
          localMirrorSize: '120 KB',
          upstreamSizeEstimated: '1.2 GB',
          storageSavingsPercent: 99.9,
          referencedPrNumber,
          referencedPrTitle: prTitle,
        }
        updatedList = [newRepo, ...prev]
      }

      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          const customOnly = updatedList.filter(
            (r) => r.fullName !== 'onnxruntime/onnxruntime-qnn',
          )
          window.sessionStorage.setItem('review-stack:custom-repositories', JSON.stringify(customOnly))

          const existingPrsJson = window.sessionStorage.getItem('review-stack:custom-pull-requests')
          const existingPrsMap = existingPrsJson ? JSON.parse(existingPrsJson) : {}
          const currentPrs = existingPrsMap[repoFullName] ?? []
          if (!currentPrs.some((p: {number: number}) => p.number === referencedPrNumber)) {
            const newPrItem = {
              number: referencedPrNumber,
              title: prTitle,
              author: 'review-author',
              authorAvatarUrl: '',
              state: 'open',
              isDraft: false,
              baseBranch: 'main',
              headBranch: `feature/pr-${referencedPrNumber}`,
              baseSha: '8a11b02000000000000000000000000000000000',
              headSha: 'd79f2c1000000000000000000000000000000000',
              roundCount: 1,
              activeRoundId: `round-${referencedPrNumber}`,
              activeStackId: `stack-${referencedPrNumber}`,
              activeStackTitle: `Review Stack · PR #${referencedPrNumber}`,
              activeStackStatus: 'verified',
              freshness: 'current',
              seniorApproved: 1,
              updatedAt: new Date().toISOString(),
            }
            existingPrsMap[repoFullName] = [newPrItem, ...currentPrs]
            window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(existingPrsMap))
          }
          window.dispatchEvent(new Event('review-stack:storage-change'))
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }

      return updatedList
    })
  }

  const handleConfirmDisconnect = () => {
    if (!repoToDisconnect) return
    const fullName = repoToDisconnect.fullName
    const fullNameLower = fullName.toLowerCase()

    setRepoList((prev) => prev.filter((r) => r.fullName.toLowerCase() !== fullNameLower))

    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        // 1. Remove from custom-repositories
        const currentCustomJson = window.sessionStorage.getItem('review-stack:custom-repositories')
        const currentCustom = currentCustomJson ? JSON.parse(currentCustomJson) : []
        if (Array.isArray(currentCustom)) {
          const updatedCustom = currentCustom.filter(
            (r: GitHubRepository) => r.fullName.toLowerCase() !== fullNameLower,
          )
          window.sessionStorage.setItem('review-stack:custom-repositories', JSON.stringify(updatedCustom))
        }

        // 2. Remove from custom-pull-requests
        const currentPrsJson = window.sessionStorage.getItem('review-stack:custom-pull-requests')
        if (currentPrsJson) {
          const currentPrs = JSON.parse(currentPrsJson)
          delete currentPrs[fullName]
          window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(currentPrs))
        }

        // 3. Mark in disconnected fixtures
        const currentDisconnectedJson = window.sessionStorage.getItem('review-stack:disconnected-fixtures')
        const currentDisconnected = currentDisconnectedJson ? JSON.parse(currentDisconnectedJson) : []
        if (Array.isArray(currentDisconnected) && !currentDisconnected.some((s: string) => s.toLowerCase() === fullNameLower)) {
          window.sessionStorage.setItem(
            'review-stack:disconnected-fixtures',
            JSON.stringify([...currentDisconnected, fullName]),
          )
        }

        window.dispatchEvent(new Event('review-stack:storage-change'))
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }

    setDisconnectNotification(`已中斷與 ${fullName} 的鏡像連結。`)
    setSuccessNotification(null)
    setRepoToDisconnect(null)
  }

  const filteredRepositories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return combinedRepositories
    return combinedRepositories.filter((repo) => {
      return (
        repo.fullName.toLowerCase().includes(query) ||
        repo.description.toLowerCase().includes(query)
      )
    })
  }, [combinedRepositories, searchQuery])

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
      ) : connectionState === 'empty' || combinedRepositories.length === 0 ? (
        <div className={styles.emptyStateCard}>
          <RepoIcon size={44} className={styles.mutedIcon} />
          <Heading as="h2" className={styles.emptyTitle}>
            No repositories found
          </Heading>
          <Text className={styles.emptyText}>
            No repositories match your active installations or filter criteria.
          </Text>
          <Button onClick={() => setIsMirrorModalOpen(true)}>
            + Mirror Target Repo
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
              + Mirror Target Repo
            </Button>
          </section>

          {successNotification && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                backgroundColor: '#dafbe1',
                border: '1px solid #4ac26b',
                borderRadius: '8px',
                marginBottom: '16px',
                color: '#1a7f37',
                fontSize: '14px',
              }}
              role="alert"
            >
              <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                <CheckCircleFillIcon size={16} />
                <span>
                  已成功鏡像掛載 <strong>{successNotification.repo}</strong>（同步 PR #{successNotification.pr}）！
                </span>
              </div>
              <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                <Link href={`/${successNotification.repo}/pulls`}>
                  <Button size="small" variant="primary">前往 PR 列表</Button>
                </Link>
                <Button size="small" variant="invisible" onClick={() => setSuccessNotification(null)}>✕</Button>
              </div>
            </div>
          )}

          {disconnectNotification && (
            <div className={styles.disconnectionAlert} role="status">
              <span>{disconnectNotification}</span>
              <Button
                size="small"
                variant="invisible"
                onClick={() => setDisconnectNotification(null)}
                aria-label="Dismiss notification"
              >
                ✕
              </Button>
            </div>
          )}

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
                      {repo.syncStatus === 'rate-limited' ? (
                        <Label variant="attention">Rate limited</Label>
                      ) : (
                        <Label variant="success">Synced</Label>
                      )}
                      {repo.isMirror && (
                        <Label variant="accent">Mirrored</Label>
                      )}
                    </div>

                    <div className={styles.repoCardActions}>
                      <Link href={`/${repo.owner}/${repo.name}/pulls`} className={styles.cardActionLink}>
                        <Button size="small">View pull requests</Button>
                      </Link>
                      <Button
                        size="small"
                        variant="invisible"
                        className={styles.disconnectButton}
                        onClick={() => setRepoToDisconnect(repo)}
                        aria-label={`Disconnect ${repo.fullName}`}
                      >
                        Disconnect
                      </Button>
                    </div>
                  </div>

                  <p className={styles.repoDescription}>{repo.description}</p>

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

      <DisconnectModal
        isOpen={Boolean(repoToDisconnect)}
        repoFullName={repoToDisconnect?.fullName ?? ''}
        onClose={() => setRepoToDisconnect(null)}
        onConfirm={handleConfirmDisconnect}
      />
    </div>
  )
}
