'use client'

import {
  ClockIcon,
  DiffIcon,
  GitPullRequestIcon,
  LockIcon,
  OrganizationIcon,
  PersonIcon,
  RepoIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '@primer/octicons-react'
import {Button, CounterLabel, Heading, Label, Text, TextInput} from '@primer/react'
import Link from 'next/link'
import {useMemo, useState} from 'react'

import {Octicon} from '@/components/octicon'
import {
  defaultInstallation,
  defaultRepositories,
  secondaryInstallation,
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
import styles from './repositories-view.module.css'

interface RepositoriesViewProps {
  initialState?: GitHubConnectionState
  repositories?: GitHubRepository[]
  installations?: GitHubInstallation[]
}

export function RepositoriesView({
  initialState = 'connected',
  repositories = defaultRepositories,
  installations = [defaultInstallation, secondaryInstallation],
}: RepositoriesViewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedOrg, setSelectedOrg] = useState<string>('all')

  const filteredRepositories = useMemo(() => {
    return repositories.filter((repo) => {
      const matchesSearch =
        repo.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        repo.description.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesOrg = selectedOrg === 'all' || repo.owner === selectedOrg
      return matchesSearch && matchesOrg
    })
  }, [repositories, searchQuery, selectedOrg])

  const totalOpenPrs = useMemo(
    () => repositories.reduce((sum, r) => sum + r.openPullRequestCount, 0),
    [repositories],
  )
  const totalActiveStacks = useMemo(
    () => repositories.reduce((sum, r) => sum + r.activeReviewStackCount, 0),
    [repositories],
  )

  return (
    <div className={`page-width ${styles.page}`}>
      <ConnectionStatusBanner
        activeState={connectionState}
        onStateChange={setConnectionState}
      />

      {connectionState === 'disconnected' ? (
        <DisconnectedView />
      ) : connectionState === 'installation-required' ? (
        <InstallationRequiredView orgName={selectedOrg !== 'all' ? selectedOrg : 'octo-labs'} />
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
          <Octicon icon={RepoIcon} size={48} className={styles.mutedIcon} />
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
                <Octicon icon={ShieldCheckIcon} size={14} className={styles.shieldIcon} /> GitHub integration · Read-only
              </Text>
              <Heading as="h1" className={styles.title}>
                Connected repositories
              </Heading>
              <Text className={styles.subtitle}>
                Select a repository to inspect pull requests and immutable review rounds.
              </Text>
            </div>

            <div className={styles.statsBar}>
              <div className={styles.statCard}>
                <span className={styles.statNumber}>{repositories.length}</span>
                <span className={styles.statLabel}>Repositories</span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statNumber}>{totalOpenPrs}</span>
                <span className={styles.statLabel}>Open PRs</span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statNumber}>{totalActiveStacks}</span>
                <span className={styles.statLabel}>Active stacks</span>
              </div>
            </div>
          </section>

          <section className={styles.controlsBar} aria-label="Repository search and filters">
            <TextInput
              aria-label="Search repositories"
              leadingVisual={SearchIcon}
              placeholder="Find a repository…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />

            <div className={styles.orgFilterGroup} role="group" aria-label="Filter by account">
              <span className={styles.filterLabel}>Account:</span>
              <button
                type="button"
                className={`${styles.filterTab} ${selectedOrg === 'all' ? styles.activeFilterTab : ''}`}
                onClick={() => setSelectedOrg('all')}
                aria-pressed={selectedOrg === 'all'}
              >
                All <CounterLabel>{repositories.length}</CounterLabel>
              </button>
              {installations.map((inst) => (
                <button
                  key={inst.id}
                  type="button"
                  className={`${styles.filterTab} ${selectedOrg === inst.accountName ? styles.activeFilterTab : ''}`}
                  onClick={() => setSelectedOrg(inst.accountName)}
                  aria-pressed={selectedOrg === inst.accountName}
                >
                  <Octicon
                    icon={inst.accountType === 'Organization' ? OrganizationIcon : PersonIcon}
                    size={14}
                  />
                  {inst.accountName}
                </button>
              ))}
            </div>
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
                      <Octicon icon={RepoIcon} size={20} className={styles.repoIcon} />
                      <Link
                        href={`/${repo.owner}/${repo.name}/pulls`}
                        className={styles.repoNameLink}
                      >
                        <strong>{repo.owner}</strong> / <span className={styles.repoName}>{repo.name}</span>
                      </Link>
                      <Label variant="secondary" className={styles.visibilityLabel}>
                        {repo.visibility === 'private' ? (
                          <>
                            <Octicon icon={LockIcon} size={12} /> Private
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
                    </div>

                    <Link href={`/${repo.owner}/${repo.name}/pulls`} className={styles.cardActionLink}>
                      <Button size="small">View pull requests</Button>
                    </Link>
                  </div>

                  <p className={styles.repoDescription}>{repo.description}</p>

                  <div className={styles.repoCardFooter}>
                    <div className={styles.repoMetadataGroup}>
                      <span className={styles.metaItem}>
                        <Octicon icon={GitPullRequestIcon} size={14} />
                        <strong>{repo.openPullRequestCount}</strong> open PRs
                      </span>
                      <span className={styles.metaDivider}>·</span>
                      <span className={styles.metaItem}>
                        <Octicon icon={DiffIcon} size={14} />
                        <strong>{repo.activeReviewStackCount}</strong> active stacks
                      </span>
                      <span className={styles.metaDivider}>·</span>
                      <span className={styles.metaItem}>
                        <Octicon icon={ClockIcon} size={14} />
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
            <Octicon icon={ShieldCheckIcon} size={16} className={styles.shieldIcon} />
            <Text>
              Review Stack synchronizes repository metadata without modifying source repositories. No push, merge, or write operations are ever executed.
            </Text>
          </footer>
        </>
      )}
    </div>
  )
}
