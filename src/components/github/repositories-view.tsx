'use client'

import {
  ClockIcon,
  DiffIcon,
  GitPullRequestIcon,
  LockIcon,
  RepoIcon,
  SearchIcon,
  ShieldCheckIcon,
} from '@primer/octicons-react'
import {Button, CounterLabel, Heading, Label, Text, TextInput} from '@primer/react'
import Link from 'next/link'
import {useMemo, useState} from 'react'

import {Octicon} from '@/components/octicon'
import {defaultRepositories} from '@/fixtures/github/fixtures'
import type {GitHubConnectionState, GitHubRepository} from '@/fixtures/github/types'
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
}

export function RepositoriesView({
  initialState = 'connected',
  repositories = defaultRepositories,
}: RepositoriesViewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredRepositories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return repositories

    return repositories.filter((repo) => {
      return (
        repo.fullName.toLowerCase().includes(query) ||
        repo.description.toLowerCase().includes(query)
      )
    })
  }, [repositories, searchQuery])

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
              <div className={styles.titleRow}>
                <Heading as="h1" className={styles.title}>
                  Connected repositories
                </Heading>
                <CounterLabel aria-label={`${filteredRepositories.length} repositories`}>
                  {filteredRepositories.length}
                </CounterLabel>
              </div>
              <Text className={styles.subtitle}>
                Select a repository to inspect pull requests and immutable review rounds.
              </Text>
            </div>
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
