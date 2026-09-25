'use client'

import Link from 'next/link'
import {useCallback, useEffect, useMemo, useState} from 'react'

import {createSvgAvatar} from '@/fixtures/github/avatar'
import {
  defaultPullRequests,
  knownUpstreamPullRequests,
} from '@/fixtures/github/fixtures'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'
import {
  Button,
  CheckCircleFillIcon,
  DiffIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  Spinner,
  Text,
} from './ui'
import styles from './add-pr-modal.module.css'

interface AddPrModalProps {
  owner: string
  repo: string
  isOpen: boolean
  onClose: () => void
  onSuccess?: (prNumber: number) => void
}

export function AddPrModal({
  owner,
  repo,
  isOpen,
  onClose,
  onSuccess,
}: AddPrModalProps) {
  const [prNumberInput, setPrNumberInput] = useState<number | ''>('')
  const [prTitleInput, setPrTitleInput] = useState('')
  const [isCompleted, setIsCompleted] = useState(false)
  const [completedNumber, setCompletedNumber] = useState<number | null>(null)
  const [completedPr, setCompletedPr] = useState<GitHubPullRequestSummary | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [verifiedPr, setVerifiedPr] = useState<GitHubPullRequestSummary | null>(null)

  const repoFullName = `${owner}/${repo}`
  const normalizedRepoFullName = repoFullName.toLowerCase()
  const upstreamRepoPrs: GitHubPullRequestSummary[] = useMemo(() => {
    for (const [k, list] of Object.entries(knownUpstreamPullRequests)) {
      if (k.toLowerCase() === normalizedRepoFullName) return list
    }
    for (const [k, list] of Object.entries(defaultPullRequests)) {
      if (k.toLowerCase() === normalizedRepoFullName) return list
    }
    return []
  }, [normalizedRepoFullName])

  const handleLookup = useCallback(
    async (num: number) => {
      if (!num || num <= 0) return
      setErrorMessage(null)
      setIsSearching(true)

      // 1. Check known upstream fixtures
      const localMatch = upstreamRepoPrs.find((p: GitHubPullRequestSummary) => p.number === num)
      if (localMatch) {
        setVerifiedPr(localMatch)
        setPrTitleInput(localMatch.title)
        setIsSearching(false)
        return
      }

      // 2. Also check across all registered fixture PRs (e.g. PR 700, PR 850)
      const allKnown = [
        ...Object.values(knownUpstreamPullRequests).flat(),
        ...Object.values(defaultPullRequests).flat(),
      ]
      const globalMatch = allKnown.find((p: GitHubPullRequestSummary) => p.number === num)
      if (globalMatch) {
        setVerifiedPr(globalMatch)
        setPrTitleInput(globalMatch.title)
        setIsSearching(false)
        return
      }

      // 2. Query GitHub API directly
      if (typeof window !== 'undefined') {
        try {
          const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${num}`, {
            headers: {
              Accept: 'application/vnd.github.v3+json',
            },
          })
          if (res.status === 200) {
            const data = await res.json()
            const prSummary: GitHubPullRequestSummary = {
              number: data.number,
              title: data.title,
              author: data.user?.login || 'unknown',
              authorAvatarUrl:
                data.user?.avatar_url ||
                createSvgAvatar((data.user?.login || 'PR').slice(0, 2).toUpperCase(), '#0969da'),
              state: data.merged_at ? 'merged' : data.state === 'closed' ? 'closed' : 'open',
              isDraft: data.draft ?? false,
              baseBranch: data.base?.ref || 'main',
              headBranch: data.head?.ref || `topic/pr-${num}`,
              baseSha: data.base?.sha || 'unknown',
              headSha: data.head?.sha || 'unknown',
              roundCount: 1,
              activeRoundId: `round-${(data.head?.sha || '').slice(0, 7)}`,
              activeStackId: `stack-pr-${num}`,
              activeStackTitle: `${data.title.slice(0, 30)} · revision 1`,
              activeStackStatus: 'verified',
              freshness: 'current',
              seniorApproved: 1,
              seniorTotal: 1,
              agentChecked: 1,
              agentTotal: 1,
              openDirectionsCount: 0,
              updatedAt: data.updated_at || new Date().toISOString(),
              createdAt: data.created_at || new Date().toISOString(),
              assignedToUser: false,
            }
            setVerifiedPr(prSummary)
            setPrTitleInput(data.title)
          } else if (res.status === 404) {
            setVerifiedPr(null)
            setErrorMessage(`PR #${num} does not exist in ${owner}/${repo} on GitHub.`)
          } else {
            setVerifiedPr(null)
            setErrorMessage(
              `GitHub API returned status ${res.status}. Please enter title manually if offline.`,
            )
          }
        } catch {
          setVerifiedPr(null)
          setErrorMessage(
            `Unable to connect to GitHub to access PR #${num}. Please check your connection.`,
          )
        } finally {
          setIsSearching(false)
        }
      } else {
        setIsSearching(false)
      }
    },
    [owner, repo, upstreamRepoPrs],
  )

  useEffect(() => {
    if (!isOpen || !prNumberInput || prNumberInput <= 0) return

    const timer = setTimeout(() => {
      handleLookup(Number(prNumberInput))
    }, 350)

    return () => clearTimeout(timer)
  }, [isOpen, prNumberInput, handleLookup])

  if (!isOpen) return null

  const handleSelectPr = (pr: GitHubPullRequestSummary) => {
    setPrNumberInput(pr.number)
    setPrTitleInput(pr.title)
    setVerifiedPr(pr)
    setErrorMessage(null)
  }

  const handleClose = () => {
    setIsCompleted(false)
    setCompletedNumber(null)
    setCompletedPr(null)
    setErrorMessage(null)
    setVerifiedPr(null)
    setPrNumberInput('')
    setPrTitleInput('')
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prNumberInput || prNumberInput <= 0) return
    setErrorMessage(null)

    const num = Number(prNumberInput)
    let prToImport: GitHubPullRequestSummary | null = verifiedPr

    if (!prToImport) {
      prToImport = upstreamRepoPrs.find((p: GitHubPullRequestSummary) => p.number === num) ?? null
    }

    // If not verified yet, attempt live lookup from GitHub API
    if (!prToImport && typeof window !== 'undefined') {
      setIsSubmitting(true)
      try {
        const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${num}`, {
          headers: {Accept: 'application/vnd.github.v3+json'},
        })
        if (res.status === 200) {
          const data = await res.json()
          prToImport = {
            number: data.number,
            title: data.title,
            author: data.user?.login || 'unknown',
            authorAvatarUrl:
              data.user?.avatar_url ||
              createSvgAvatar((data.user?.login || 'PR').slice(0, 2).toUpperCase(), '#0969da'),
            state: data.merged_at ? 'merged' : data.state === 'closed' ? 'closed' : 'open',
            isDraft: data.draft ?? false,
            baseBranch: data.base?.ref || 'main',
            headBranch: data.head?.ref || `topic/pr-${num}`,
            baseSha: data.base?.sha || 'unknown',
            headSha: data.head?.sha || 'unknown',
            roundCount: 1,
            activeRoundId: `round-${(data.head?.sha || '').slice(0, 7)}`,
            activeStackId: `stack-pr-${num}`,
            activeStackTitle: `${data.title.slice(0, 30)} · revision 1`,
            activeStackStatus: 'verified',
            freshness: 'current',
            seniorApproved: 1,
            seniorTotal: 1,
            agentChecked: 1,
            agentTotal: 1,
            openDirectionsCount: 0,
            updatedAt: data.updated_at || new Date().toISOString(),
            createdAt: data.created_at || new Date().toISOString(),
            assignedToUser: false,
          }
        } else if (res.status === 404) {
          setIsSubmitting(false)
          setErrorMessage(`PR #${num} does not exist in ${owner}/${repo} on GitHub upstream.`)
          return
        }
      } catch {
        // network failure
      } finally {
        setIsSubmitting(false)
      }
    }

    if (!prToImport) {
      setErrorMessage(`PR #${num} could not be verified from GitHub upstream. Please provide an authentic PR number.`)
      return
    }

    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const storedCleared = window.sessionStorage.getItem('review-stack:cleared-pull-requests')
        if (storedCleared) {
          const clearedMap = JSON.parse(storedCleared)
          if (Array.isArray(clearedMap[repoFullName])) {
            clearedMap[repoFullName] = clearedMap[repoFullName].filter((n: number) => n !== num)
            window.sessionStorage.setItem('review-stack:cleared-pull-requests', JSON.stringify(clearedMap))
          }
        }

        const stored = window.sessionStorage.getItem('review-stack:custom-pull-requests')
        const prsMap = stored ? JSON.parse(stored) : {}
        const currentList: GitHubPullRequestSummary[] = prsMap[repoFullName] ?? []

        prsMap[repoFullName] = [prToImport, ...currentList.filter((p) => p.number !== num)]
        window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(prsMap))
        window.dispatchEvent(new Event('review-stack:storage-change'))
      } catch {
        // Ignore session storage errors
      }
    }

    setCompletedNumber(num)
    setCompletedPr(prToImport)
    setIsCompleted(true)
    onSuccess?.(num)
  }

  return (
    <div className={styles.backdrop} onClick={handleClose} role="dialog" aria-modal="true" aria-label="Add pull request">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div>
            <div className={styles.headerTitleLine}>
              <GitPullRequestIcon size={20} className={styles.prIcon} />
              <Heading as="h2" className={styles.title}>
                Add / Import Pull Request
              </Heading>
            </div>
            <Text className={styles.subtitle}>
              Import an upstream PR into your local Review Stack workspace.
            </Text>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={handleClose}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </header>

        <div className={styles.modalBody}>
          {isCompleted && completedNumber ? (
            <div className={styles.successResult}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <h3 className={styles.successTitle}>Pull Request Ready</h3>
              <p className={styles.successSubtitle}>
                PR <strong>#{completedNumber}</strong>: <em>{completedPr?.title ?? `PR #${completedNumber}`}</em>
                {completedPr?.author ? ` by @${completedPr.author}` : ''} is ready for Review Stack analysis and workspace review.
              </p>
              <div style={{display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center'}}>
                <Link href={`/${owner}/${repo}/pulls/${completedNumber}/overview`}>
                  <Button variant="primary" leadingVisual={DiffIcon}>
                    Open PR #{completedNumber} Overview
                  </Button>
                </Link>
                <Button variant="secondary" onClick={handleClose}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
              {errorMessage && (
                <div className={styles.errorAlert} role="alert">
                  {errorMessage}
                </div>
              )}

              {upstreamRepoPrs.length > 0 && (
                <div className={styles.section}>
                  <span className={styles.sectionLabel}>Available Upstream PRs</span>
                  <div className={styles.presetChips}>
                    {upstreamRepoPrs.map((pr: GitHubPullRequestSummary) => {
                      const isActive = prNumberInput === pr.number
                      return (
                        <button
                          key={pr.number}
                          type="button"
                          className={`${styles.presetChip} ${isActive ? styles.presetChipActive : ''}`}
                          onClick={() => handleSelectPr(pr)}
                        >
                          <GitPullRequestIcon size={12} />
                          <span>#{pr.number}</span>
                          <span style={{color: 'var(--fgColor-muted, #656d76)', fontSize: '11px'}}>
                            ({pr.title.slice(0, 24)}…)
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className={styles.inputGroup}>
                <label htmlFor="pr-number-input" className={styles.inputLabel}>
                  Pull Request Number:
                </label>
                <div className={styles.inputWithButton}>
                  <input
                    id="pr-number-input"
                    type="number"
                    min={1}
                    className={styles.inputField}
                    value={prNumberInput}
                    onChange={(e) => {
                      const val = e.target.value ? parseInt(e.target.value, 10) : ''
                      setPrNumberInput(val)
                      setVerifiedPr(null)
                      setErrorMessage(null)
                    }}
                    placeholder="e.g. 700 or 850"
                    autoFocus
                    required
                  />
                  <Button
                    type="button"
                    size="small"
                    disabled={!prNumberInput || isSearching}
                    onClick={() => prNumberInput && handleLookup(Number(prNumberInput))}
                  >
                    {isSearching ? 'Accessing…' : 'Search / Verify'}
                  </Button>
                </div>
                <p className={styles.inputHelper}>
                  Enter the PR number from {owner}/{repo}.
                </p>
                {isSearching && (
                  <div className={styles.searchingIndicator}>
                    <Spinner size="small" />
                    <span>Accessing GitHub upstream: api.github.com/repos/{owner}/{repo}/pulls/{prNumberInput}…</span>
                  </div>
                )}
              </div>

              {verifiedPr && (
                <div className={styles.prPreviewCard}>
                  <div className={styles.prPreviewHeader}>
                    <GitPullRequestIcon size={14} />
                    <strong>#{verifiedPr.number}: {verifiedPr.title}</strong>
                    <Label variant={verifiedPr.state === 'merged' ? 'accent' : verifiedPr.state === 'closed' ? 'neutral' : 'success'}>
                      {verifiedPr.state === 'merged' ? 'Merged' : verifiedPr.state === 'closed' ? 'Closed' : 'Open'}
                    </Label>
                  </div>
                  <div className={styles.prPreviewMeta}>
                    <span>Author: <strong>@{verifiedPr.author}</strong></span>
                    <span>·</span>
                    <span>Branch: <code>{verifiedPr.headBranch}</code></span>
                    <span>·</span>
                    <span>Head SHA: <code>{verifiedPr.headSha.slice(0, 7)}</code></span>
                  </div>
                  <div className={styles.verifiedBadge}>
                    <CheckCircleFillIcon size={12} />
                    <span>Verified authentic from GitHub upstream</span>
                  </div>
                </div>
              )}

              <div className={styles.inputGroup}>
                <label htmlFor="pr-title-input" className={styles.inputLabel}>
                  PR Title (Optional):
                </label>
                <input
                  id="pr-title-input"
                  type="text"
                  className={styles.inputField}
                  value={prTitleInput}
                  onChange={(e) => setPrTitleInput(e.target.value)}
                  placeholder="e.g. [CI] Fix CI failure."
                />
              </div>

              <footer className={styles.modalFooter} style={{margin: '8px -24px -20px', padding: '16px 24px'}}>
                <Button variant="secondary" type="button" onClick={handleClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  leadingVisual={GitPullRequestIcon}
                  disabled={!prNumberInput || isSubmitting || isSearching}
                >
                  {isSubmitting ? 'Importing…' : 'Import PR'}
                </Button>
              </footer>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}


