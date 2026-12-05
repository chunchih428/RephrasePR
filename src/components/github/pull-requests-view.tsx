'use client'

import {
  GitMergeIcon as PrimerGitMergeIcon,
  GitPullRequestClosedIcon as PrimerGitPullRequestClosedIcon,
  GitPullRequestIcon as PrimerGitPullRequestIcon,
} from '@primer/octicons-react'
import Link from 'next/link'
import {useCallback, useEffect, useMemo, useState, useSyncExternalStore} from 'react'

import {
  defaultPullRequests,
  defaultRepositories,
  getPullRequestOverviewData,
  knownUpstreamPullRequests,
} from '@/fixtures/github/fixtures'
import {createSvgAvatar} from '@/fixtures/github/avatar'
import type {
  GitHubConnectionState,
  GitHubPullRequestSummary,
  GitHubRepository,
} from '@/fixtures/github/types'
import {AddPrModal} from './add-pr-modal'
import {
  DisconnectedView,
  EmptyRepositoryView,
  LoadingSkeletonView,
  RateLimitedView,
} from './connection-states'
import {ConnectionStatusBanner} from './connection-status-banner'
import {LostAccessView} from './lost-access-view'
import {
  AlertFillIcon,
  Button,
  CheckCircleFillIcon,
  CommentDiscussionIcon,
  CounterLabel,
  GitPullRequestIcon,
  Heading,
  Label,
  SearchIcon,
  Text,
  TextInput,
} from './ui'
import styles from './pull-requests-view.module.css'

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('storage', callback)
  window.addEventListener('review-stack:storage-change', callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener('review-stack:storage-change', callback)
  }
}

function getCustomPrsSnapshot(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '{}'
  return window.sessionStorage.getItem('review-stack:custom-pull-requests') ?? '{}'
}

function getCustomPrsServerSnapshot(): string {
  return '{}'
}

function getCustomReposSnapshot(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '[]'
  return window.sessionStorage.getItem('review-stack:custom-repositories') ?? '[]'
}

function getCustomReposServerSnapshot(): string {
  return '[]'
}

function getClearedPrsSnapshot(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '{}'
  return window.sessionStorage.getItem('review-stack:cleared-pull-requests') ?? '{}'
}

function getClearedPrsServerSnapshot(): string {
  return '{}'
}

interface PullRequestsViewProps {
  owner: string
  repo: string
  initialState?: GitHubConnectionState
  pullRequests?: GitHubPullRequestSummary[]
  repositories?: GitHubRepository[]
}

export function PullRequestsView({
  owner,
  repo,
  initialState = 'connected',
  pullRequests,
  repositories,
}: PullRequestsViewProps) {
  const [connectionState, setConnectionState] = useState<GitHubConnectionState>(initialState)
  const [searchQuery, setSearchQuery] = useState('')
  const [stateFilter, setStateFilter] = useState<'all' | 'open' | 'closed'>('all')
  const [isAddPrModalOpen, setIsAddPrModalOpen] = useState(false)
  const [isChecking, setIsChecking] = useState(false)
  const [checkMessage, setCheckMessage] = useState<{tone: 'success' | 'danger'; text: string} | null>(null)
  const [clearingPrNumber, setClearingPrNumber] = useState<number | null>(null)
  const [optimisticallyClearedPrNumbers, setOptimisticallyClearedPrNumbers] = useState<Set<number>>(
    () => new Set(),
  )
  const [discoveredPrs, setDiscoveredPrs] = useState<GitHubPullRequestSummary[]>([])
  const [livePullRequests, setLivePullRequests] = useState<GitHubPullRequestSummary[] | null>(pullRequests ?? null)
  const [upstreamStates, setUpstreamStates] = useState<Record<number, {
    state: GitHubPullRequestSummary['state']
    updatedAt: string
  }>>({})

  const refreshDbPrs = useCallback(async () => {
    try {
      const res = await fetch(`/api/db/pull-requests?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.pullRequests)) {
          setLivePullRequests(data.pullRequests)
        }
      }
    } catch {
      // Ignore network errors
    }
  }, [owner, repo])

  useEffect(() => {
    if (typeof window === 'undefined') return

    let stopped = false
    let syncInFlight = false
    let pollTimer: number | undefined
    const syncOnce = async () => {
      if (syncInFlight) return
      syncInFlight = true
      try {
        await refreshDbPrs()
      } finally {
        syncInFlight = false
      }
    }
    const poll = async () => {
      await syncOnce()
      if (!stopped) pollTimer = window.setTimeout(poll, 3000)
    }
    void poll()

    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel('review-stack:db-sync')
      channel.onmessage = (event) => {
        if (event.data?.type === 'pr-sync') {
          void syncOnce()
        }
      }
    } catch {
      // BroadcastChannel fallback
    }

    const handleSync = () => void syncOnce()
    window.addEventListener('focus', handleSync)
    window.addEventListener('visibilitychange', handleSync)

    return () => {
      stopped = true
      if (pollTimer !== undefined) window.clearTimeout(pollTimer)
      window.removeEventListener('focus', handleSync)
      window.removeEventListener('visibilitychange', handleSync)
      channel?.close()
    }
  }, [refreshDbPrs])

  const repositoryFullName = `${owner}/${repo}`

  const customPrsJson = useSyncExternalStore(
    subscribeStorage,
    getCustomPrsSnapshot,
    getCustomPrsServerSnapshot,
  )
  const customReposJson = useSyncExternalStore(
    subscribeStorage,
    getCustomReposSnapshot,
    getCustomReposServerSnapshot,
  )
  const clearedPrsJson = useSyncExternalStore(
    subscribeStorage,
    getClearedPrsSnapshot,
    getClearedPrsServerSnapshot,
  )

  const clearedPrNumbers = useMemo<number[]>(() => {
    try {
      const map = JSON.parse(clearedPrsJson)
      return map[repositoryFullName] ?? []
    } catch {
      return []
    }
  }, [clearedPrsJson, repositoryFullName])

  const handleClearPr = async (prNumber: number) => {
    if (clearingPrNumber !== null) return
    setClearingPrNumber(prNumber)
    setOptimisticallyClearedPrNumbers((current) => new Set(current).add(prNumber))
    setCheckMessage(null)
    try {
      const response = await fetch('/api/db/pull-requests', {
        method: 'DELETE',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({owner, repo, prNumber}),
      })
      const payload = await response.json().catch(() => null) as {
        error?: {message?: string}
      } | null
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? 'The pull request could not be cleared.')
      }

      try {
        const channel = new BroadcastChannel('review-stack:db-sync')
        channel.postMessage({type: 'pr-sync'})
        channel.close()
      } catch {
        // BroadcastChannel is an enhancement; the polling fallback remains active.
      }

      setLivePullRequests((current) =>
        current ? current.filter((pullRequest) => pullRequest.number !== prNumber) : null,
      )

      if (typeof window !== 'undefined' && window.sessionStorage) {
        const storedCleared = window.sessionStorage.getItem('review-stack:cleared-pull-requests')
        const clearedMap = storedCleared ? JSON.parse(storedCleared) : {}
        const currentCleared = clearedMap[repositoryFullName] ?? []
        clearedMap[repositoryFullName] = Array.from(new Set([...currentCleared, prNumber]))
        window.sessionStorage.setItem('review-stack:cleared-pull-requests', JSON.stringify(clearedMap))

        const currentCustomJson = window.sessionStorage.getItem('review-stack:custom-pull-requests')
        if (currentCustomJson) {
          const prsMap = JSON.parse(currentCustomJson)
          const list = (prsMap[repositoryFullName] ?? []) as GitHubPullRequestSummary[]
          prsMap[repositoryFullName] = list.filter((p) => p.number !== prNumber)
          window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(prsMap))
        }

        window.dispatchEvent(new Event('review-stack:storage-change'))
      }
      setCheckMessage({tone: 'success', text: `Pull request #${prNumber} was cleared.`})
    } catch (error) {
      setCheckMessage({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'The pull request could not be cleared.',
      })
    } finally {
      setClearingPrNumber(null)
      setOptimisticallyClearedPrNumbers((current) => {
        const next = new Set(current)
        next.delete(prNumber)
        return next
      })
    }
  }

  const customPrList = useMemo<GitHubPullRequestSummary[]>(() => {
    try {
      const prsMap = JSON.parse(customPrsJson)
      return prsMap[repositoryFullName] ?? []
    } catch {
      return []
    }
  }, [customPrsJson, repositoryFullName])

  const customRepoMeta = useMemo<GitHubRepository | null>(() => {
    try {
      const repos = JSON.parse(customReposJson) as GitHubRepository[]
      return repos.find((r) => r.fullName.toLowerCase() === repositoryFullName.toLowerCase()) ?? null
    } catch {
      return null
    }
  }, [customReposJson, repositoryFullName])

  const repoMeta = useMemo(() => {
    if (repositories) {
      return (
        repositories.find(
          (r) => r.fullName.toLowerCase() === repositoryFullName.toLowerCase(),
        ) ?? null
      )
    }
    return (
      customRepoMeta ??
      defaultRepositories.find(
        (r) => r.fullName.toLowerCase() === repositoryFullName.toLowerCase(),
      ) ??
      null
    )
  }, [repositories, customRepoMeta, repositoryFullName])

  const activePrSource = livePullRequests ?? pullRequests
  const locallyStoredPullRequests = useMemo(() => {
    const clearedSet = new Set([...clearedPrNumbers, ...optimisticallyClearedPrNumbers])
    if (activePrSource) {
      const suppliedNumbers = new Set(activePrSource.map((p) => p.number))
      return [
        ...discoveredPrs.filter((p) => !suppliedNumbers.has(p.number)),
        ...activePrSource,
      ].filter((p) => !clearedSet.has(p.number))
    }
    const baseList = defaultPullRequests[repositoryFullName] ?? []
    const seenCustomNumbers = new Set<number>()
    const customAndDiscovered = [...discoveredPrs, ...customPrList].filter((pr) => {
      if (seenCustomNumbers.has(pr.number)) return false
      seenCustomNumbers.add(pr.number)
      return true
    })
    const customNumbers = new Set(customAndDiscovered.map((p) => p.number))
    const remainingBase = baseList.filter((p) => !customNumbers.has(p.number))
    return [...customAndDiscovered, ...remainingBase].filter((p) => !clearedSet.has(p.number))
  }, [
    activePrSource,
    repositoryFullName,
    customPrList,
    clearedPrNumbers,
    optimisticallyClearedPrNumbers,
    discoveredPrs,
  ])

  const mirrorPullRequestNumbers = useMemo(
    () => locallyStoredPullRequests.map((pullRequest) => pullRequest.number).sort((a, b) => a - b).join(','),
    [locallyStoredPullRequests],
  )
  const hasMirrorTarget = Boolean(
    repoMeta?.isMirror || repoMeta?.mirrorTargetUrl || repoMeta?.fixtureSourceUrl,
  )

  useEffect(() => {
    if (!hasMirrorTarget || !mirrorPullRequestNumbers) return

    let stopped = false
    const syncStates = async () => {
      try {
        const response = await fetch(
          `/api/github/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pull-request-states?numbers=${encodeURIComponent(mirrorPullRequestNumbers)}`,
          {headers: {Accept: 'application/json'}},
        )
        if (!response.ok) return
        const payload = await response.json() as {pullRequests?: Array<{
          number: number
          state: GitHubPullRequestSummary['state']
          updatedAt: string
        }>}
        if (stopped || !Array.isArray(payload.pullRequests)) return

        const nextStates: Record<number, {
          state: GitHubPullRequestSummary['state']
          updatedAt: string
        }> = {}
        for (const pullRequest of payload.pullRequests) {
          if (
            Number.isSafeInteger(pullRequest.number) &&
            ['open', 'closed', 'merged'].includes(pullRequest.state) &&
            Number.isFinite(Date.parse(pullRequest.updatedAt))
          ) {
            nextStates[pullRequest.number] = {
              state: pullRequest.state,
              updatedAt: pullRequest.updatedAt,
            }
          }
        }
        setUpstreamStates(nextStates)
      } catch {
        // Keep the last locally known state when the read-only upstream check is unavailable.
      }
    }

    void syncStates()
    window.addEventListener('focus', syncStates)
    return () => {
      stopped = true
      window.removeEventListener('focus', syncStates)
    }
  }, [hasMirrorTarget, mirrorPullRequestNumbers, owner, repo])

  const rawPullRequests = useMemo(
    () => locallyStoredPullRequests.map((pullRequest) => {
      const upstream = upstreamStates[pullRequest.number]
      return upstream
        ? {...pullRequest, state: upstream.state, updatedAt: upstream.updatedAt}
        : pullRequest
    }),
    [locallyStoredPullRequests, upstreamStates],
  )

  const handleCheckNewPrs = async () => {
    setIsChecking(true)
    setCheckMessage(null)
    try {
      const response = await fetch(
        `/api/github/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/discover-pull-requests`,
        {headers: {Accept: 'application/json'}},
      )
      if (!response.ok) throw new Error('upstream check failed')
      const payload = await response.json() as {pullRequests?: Array<{
        number: number
        title: string
        authorLogin: string
        authorAvatarUrl: string
        state: 'open'
        draft: boolean
        base: {ref: string; sha: string}
        head: {ref: string; sha: string}
        updatedAt: string
      }>}
      const existingNumbers = new Set(rawPullRequests.map((pr) => pr.number))
      const clearedNumbers = new Set(clearedPrNumbers)
      const additions = (payload.pullRequests ?? [])
        .filter((pr) => !existingNumbers.has(pr.number) && !clearedNumbers.has(pr.number))
        .map<GitHubPullRequestSummary>((pr) => ({
          number: pr.number,
          title: pr.title,
          author: pr.authorLogin,
          authorAvatarUrl: pr.authorAvatarUrl || createSvgAvatar(pr.authorLogin.slice(0, 2).toUpperCase(), '#0969da'),
          state: 'open',
          isDraft: pr.draft,
          baseBranch: pr.base.ref,
          headBranch: pr.head.ref,
          baseSha: pr.base.sha,
          headSha: pr.head.sha,
          roundCount: 0,
          activeStackStatus: 'none',
          freshness: 'current',
          seniorApproved: 0,
          seniorTotal: 0,
          agentChecked: 0,
          agentTotal: 0,
          openDirectionsCount: 0,
          updatedAt: pr.updatedAt,
          assignedToUser: false,
        }))

      if (additions.length === 0) {
        setCheckMessage({tone: 'success', text: 'Checked GitHub. No new open pull requests found.'})
        return
      }

      setDiscoveredPrs((current) => [
        ...additions,
        ...current.filter((pr) => !additions.some((addition) => addition.number === pr.number)),
      ])
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const stored = window.sessionStorage.getItem('review-stack:custom-pull-requests')
        const prsMap = stored ? JSON.parse(stored) : {}
        const currentList = (prsMap[repositoryFullName] ?? []) as GitHubPullRequestSummary[]
        prsMap[repositoryFullName] = [
          ...additions,
          ...currentList.filter((pr) => !additions.some((addition) => addition.number === pr.number)),
        ]
        window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(prsMap))
        window.dispatchEvent(new Event('review-stack:storage-change'))
      }
    } catch {
      const localCandidates = Object.entries(knownUpstreamPullRequests).find(
        ([fullName]) => fullName.toLowerCase() === repositoryFullName.toLowerCase(),
      )?.[1] ?? []
      const existingNumbers = new Set(rawPullRequests.map((pr) => pr.number))
      const additions = localCandidates.filter(
        (pr) => !existingNumbers.has(pr.number) && !clearedPrNumbers.includes(pr.number),
      )
      if (additions.length > 0) {
        setDiscoveredPrs(additions)
      } else {
        setCheckMessage({
          tone: 'danger',
          text: 'GitHub could not be reached. Try again or add a pull request by number.',
        })
      }
    } finally {
      setIsChecking(false)
    }
  }

  const sortedAndFilteredPRs = useMemo(() => {
    return rawPullRequests
      .filter((pr) => {
        const matchesSearch =
          pr.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          pr.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
          `#${pr.number}`.includes(searchQuery)
        const matchesState =
          stateFilter === 'all'
            ? true
            : stateFilter === 'open'
              ? pr.state === 'open'
              : pr.state === 'closed' || pr.state === 'merged'
        return matchesSearch && matchesState
      })
      .sort((a, b) => {
        // Priority 1: Assigned to current user
        if (a.assignedToUser && !b.assignedToUser) return -1
        if (!a.assignedToUser && b.assignedToUser) return 1
        // Priority 2: PRs whose current round needs Review Stack attention
        const aNeedsStackAttention = a.activeStackStatus === 'none' || a.freshness === 'stale'
        const bNeedsStackAttention = b.activeStackStatus === 'none' || b.freshness === 'stale'
        if (aNeedsStackAttention && !bNeedsStackAttention) return -1
        if (!aNeedsStackAttention && bNeedsStackAttention) return 1
        // Priority 3: Recently updated
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      })
  }, [rawPullRequests, searchQuery, stateFilter])

  const openCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state === 'open').length,
    [rawPullRequests],
  )
  const closedCount = useMemo(
    () => rawPullRequests.filter((pr) => pr.state === 'closed' || pr.state === 'merged').length,
    [rawPullRequests],
  )

  return (
    <div className={`page-width ${styles.page}`}>
      {connectionState !== 'connected' && (
        <ConnectionStatusBanner
          activeState={connectionState}
          onStateChange={setConnectionState}
        />
      )}

      {checkMessage ? (
        <div
          className={`${styles.operationMessage} ${checkMessage.tone === 'danger' ? styles.operationMessageDanger : ''}`}
          role={checkMessage.tone === 'danger' ? 'alert' : 'status'}
        >
          {checkMessage.text}
        </div>
      ) : null}

      {connectionState === 'disconnected' ? (
        <DisconnectedView />
      ) : connectionState === 'access-denied' ? (
        <LostAccessView
          owner={owner}
          repo={repo}
          reason="Repository collaborator access expired or was revoked by the organization administrator."
        />
      ) : connectionState === 'rate-limited' ? (
        <RateLimitedView resetsInMinutes={14} />
      ) : connectionState === 'loading' ? (
        <LoadingSkeletonView label={`Loading pull requests for ${owner}/${repo}…`} />
      ) : rawPullRequests.length === 0 ? (
        <EmptyRepositoryView
          owner={owner}
          repo={repo}
          onCheckNewPrs={handleCheckNewPrs}
          onAddPr={() => setIsAddPrModalOpen(true)}
          isChecking={isChecking}
        />
      ) : (
        <>
          <section className={styles.headerRow}>
            <div>
              <div className={styles.titleLine}>
                <Heading as="h1" className={styles.title}>Pull requests</Heading>
                <Label variant="neutral">{`${rawPullRequests.length} total`}</Label>
              </div>
              <Text className={styles.subtitle}>
                Inspect immutable Review Rounds and launch Review Stack workspaces.
              </Text>
            </div>
            <div className={styles.headerActions}>
              <Button
                variant="primary"
                leadingVisual={GitPullRequestIcon}
                onClick={() => setIsAddPrModalOpen(true)}
              >
                Add PR
              </Button>
            </div>
          </section>

          <section className={styles.filterBar} aria-label="Filter pull requests">
            <div className={styles.stateSegmented} role="group" aria-label="Filter by pull request state">
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'all' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('all')}
                aria-pressed={stateFilter === 'all'}
              >
                All <CounterLabel>{rawPullRequests.length}</CounterLabel>
              </button>
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'open' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('open')}
                aria-pressed={stateFilter === 'open'}
              >
                <GitPullRequestIcon className={styles.openIcon} size={14} />
                Open <CounterLabel>{openCount}</CounterLabel>
              </button>
              <button
                type="button"
                className={`${styles.stateTab} ${stateFilter === 'closed' ? styles.activeStateTab : ''}`}
                onClick={() => setStateFilter('closed')}
                aria-pressed={stateFilter === 'closed'}
              >
                <CheckCircleFillIcon className={styles.closedIcon} size={14} />
                Closed / Merged <CounterLabel>{closedCount}</CounterLabel>
              </button>
            </div>

            <TextInput
              aria-label="Filter pull requests"
              leadingVisual={SearchIcon}
              placeholder="Search by title, author, or #number…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </section>

          <div className={styles.prList} role="table" aria-label="Pull request table">
            <div className={styles.tableHeader} role="row">
              <span className={styles.colTitle} role="columnheader">Pull requests</span>
            </div>

            {sortedAndFilteredPRs.map((pr) => {
              const overviewHref = `/${owner}/${repo}/pulls/${pr.number}/overview`
              const overview = getPullRequestOverviewData(owner, repo, pr.number)
              const currentShaRounds = overview?.rounds?.filter((r) => r.headSha === pr.headSha) ?? []
              const calculatedRoundCount = currentShaRounds.length > 0 ? currentShaRounds.length : (pr.roundCount ?? 0)
              const calculatedDirectionsCount = currentShaRounds.reduce(
                (sum, r) => sum + (r.openDirectionsCount ?? 0),
                0,
              )

              return (
                <div
                  key={pr.number}
                  className={styles.prRow}
                  role="row"
                >
                  <div className={styles.cellTitle} role="cell">
                    <div className={styles.prIconLine}>
                      <Link
                        href={overviewHref}
                        prefetch
                        className={styles.prIconLink}
                        aria-label={`${pr.state === 'merged' ? 'Merged' : pr.state === 'closed' ? 'Closed' : 'Open'} pull request #${pr.number}`}
                      >
                        {pr.state === 'merged' ? (
                          <PrimerGitMergeIcon className={styles.mergedIcon} size={18} data-pr-state-icon="merged" />
                        ) : pr.state === 'closed' ? (
                          <PrimerGitPullRequestClosedIcon className={styles.closedIcon} size={18} data-pr-state-icon="closed" />
                        ) : (
                          <PrimerGitPullRequestIcon className={styles.openIcon} size={18} data-pr-state-icon="open" />
                        )}
                      </Link>
                      <div className={styles.prBody}>
                        <div className={styles.prHeadingLine}>
                          <Link href={overviewHref} prefetch className={styles.prTitleLink}>
                            <strong>{`#${pr.number}`}</strong> {pr.title}
                          </Link>
                          {pr.state === 'merged' ? (
                            <Label variant="accent">Merged</Label>
                          ) : pr.state === 'closed' ? (
                            <Label variant="neutral">Closed</Label>
                          ) : null}
                          {pr.activeStackStatus === 'none' ? (
                            <Label variant="attention" className={styles.staleBadge}>
                              <AlertFillIcon size={12} /> Needs Review Stack
                            </Label>
                          ) : pr.freshness === 'stale' ? (
                            <Label variant="attention" className={styles.staleBadge}>
                              <AlertFillIcon size={12} /> Stale
                            </Label>
                          ) : null}
                          {pr.isDraft ? (
                            <Label variant="attention">Draft Rephrase</Label>
                          ) : null}
                        </div>

                        <div className={styles.prMetaLine}>
                          <span>by <strong>{pr.author}</strong></span>
                          <span>·</span>
                          <span>
                            into <code>{pr.baseBranch}</code> from <code>{pr.headBranch}</code>
                          </span>
                          <span>·</span>
                          <span>{calculatedRoundCount} {calculatedRoundCount === 1 ? 'round' : 'rounds'}</span>
                          {calculatedDirectionsCount > 0 ? (
                            <>
                              <span>·</span>
                              <span className={styles.directionsMeta}>
                                <CommentDiscussionIcon size={14} />
                                {`${calculatedDirectionsCount} ${calculatedDirectionsCount === 1 ? 'direction' : 'directions'}`}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className={styles.prRowActions}>
                    <Button
                      size="small"
                      variant="invisible"
                      className={styles.clearPrButton}
                      disabled={clearingPrNumber !== null}
                      onClick={() => handleClearPr(pr.number)}
                      aria-label={`Clear pull request #${pr.number}`}
                    >
                      {clearingPrNumber === pr.number
                        ? 'Clearing…'
                        : repoMeta?.isMirror ? 'Clear mirrored PR' : 'Clear PR'}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}


      <AddPrModal
        owner={owner}
        repo={repo}
        isOpen={isAddPrModalOpen}
        onClose={() => setIsAddPrModalOpen(false)}
      />
    </div>
  )
}
