'use client'

import Link from 'next/link'
import {useState} from 'react'

import {createSvgAvatar} from '@/fixtures/github/avatar'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'
import {
  Button,
  CheckCircleFillIcon,
  DiffIcon,
  GitPullRequestIcon,
  Heading,
  Spinner,
  Text,
} from './ui'
import styles from './add-pr-modal.module.css'

interface AddPrModalProps {
  isOpen: boolean
  onClose: () => void
  owner: string
  repo: string
  onAddSuccess?: (prNumber: number, title: string) => void
}

const QUICK_SUGGESTIONS = [
  {
    number: 32711,
    title: 'session: deduplicate AutoEP custom-op domains',
  },
  {
    number: 29917,
    title: '[perftest][QNN] Enable perf_test QnnHtpShared zero-copy input on plugin-EP path',
  },
  {
    number: 42,
    title: 'Add QNN HTP FP16 precision quantization and context binary caching',
  },
]

function deterministicSha(input: string): string {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  const hex = hash.toString(16).padStart(8, '0')
  return hex.repeat(5)
}

export function AddPrModal({
  isOpen,
  onClose,
  owner,
  repo,
  onAddSuccess,
}: AddPrModalProps) {
  const [prNumberInput, setPrNumberInput] = useState<number | ''>(32711)
  const [prTitleInput, setPrTitleInput] = useState<string>('session: deduplicate AutoEP custom-op domains')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [resultInfo, setResultInfo] = useState<{
    number: number
    title: string
    reviewRoundId?: string
    headSha?: string
  } | null>(null)

  const handleClose = () => {
    setIsSubmitting(false)
    setErrorMessage(null)
    setIsCompleted(false)
    setResultInfo(null)
    onClose()
  }

  if (!isOpen) return null

  const handleSelectSuggestion = (s: {number: number; title: string}) => {
    setPrNumberInput(s.number)
    setPrTitleInput(s.title)
  }

  const handleCreateDraftPr = async () => {
    const num = typeof prNumberInput === 'number' ? prNumberInput : parseInt(String(prNumberInput), 10)
    if (!num || num < 1) {
      setErrorMessage('Please enter a valid positive Pull Request number.')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      // 1. Call standard backend import pipeline to verify authorization and initialize immutable Review Round
      const response = await fetch('/api/github/import-pr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fixture-session-reviewer',
        },
        body: JSON.stringify({
          owner,
          repository: repo,
          pullRequestNumber: num,
        }),
      })

      if (!response.ok) {
        const errJson = await response.json().catch(() => null)
        throw new Error(errJson?.error?.message || errJson?.detail || `Import failed (${response.status})`)
      }

      const result = await response.json()
      const effectiveTitle = prTitleInput.trim() || `[Draft Rephrase] PR #${num} (${owner}/${repo})`
      const headSha = result?.reviewRound?.originalHeadSha ?? deterministicSha(`${owner}/${repo}#${num}`)
      const roundId = result?.reviewRound?.id ?? `round-${num}`

      // 2. Create the new Draft Rephrased PR item
      const newPrSummary: GitHubPullRequestSummary = {
        number: num,
        title: effectiveTitle,
        author: 'reviewer',
        authorAvatarUrl: createSvgAvatar('DR', '#0969da'),
        state: 'open',
        isDraft: true,
        baseBranch: 'main',
        headBranch: `rephrase/pr-${num}`,
        baseSha: '8a11b02000000000000000000000000000000000',
        headSha,
        roundCount: 1,
        activeRoundId: roundId,
        activeStackId: `stack-rephrased-${num}`,
        activeStackTitle: `Draft rephrased commits · revision 1`,
        activeStackStatus: 'draft',
        freshness: 'current',
        seniorApproved: 0,
        seniorTotal: 1,
        agentChecked: 0,
        agentTotal: 1,
        openDirectionsCount: 0,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        assignedToUser: false,
      }

      // 3. Persist into sessionStorage
      const repoFullName = `${owner}/${repo}`
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const stored = window.sessionStorage.getItem('review-stack:custom-pull-requests')
        const prsMap = stored ? JSON.parse(stored) : {}
        const currentPrs = (prsMap[repoFullName] ?? []) as GitHubPullRequestSummary[]
        const filtered = currentPrs.filter((p) => p.number !== num)
        prsMap[repoFullName] = [newPrSummary, ...filtered]
        window.sessionStorage.setItem('review-stack:custom-pull-requests', JSON.stringify(prsMap))
        window.dispatchEvent(new Event('review-stack:storage-change'))
      }

      setResultInfo({
        number: num,
        title: effectiveTitle,
        reviewRoundId: roundId,
        headSha,
      })
      setIsCompleted(true)
      setIsSubmitting(false)
      onAddSuccess?.(num, effectiveTitle)
    } catch (err: unknown) {
      setIsSubmitting(false)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create draft rephrased commits PR.')
    }
  }

  return (
    <div className={styles.backdrop} onClick={handleClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div>
            <div className={styles.headerTitleLine}>
              <GitPullRequestIcon size={20} className={styles.prIcon} />
              <Heading as="h2" className={styles.title}>
                Add Target PR / Create Draft Rephrase
              </Heading>
            </div>
            <Text className={styles.subtitle}>
              Import an upstream PR and generate an immutable review round with a draft rephrased commits PR stack.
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
          {errorMessage ? (
            <div style={{padding: '12px 16px', background: '#ffebe9', color: '#cf222e', borderRadius: '6px', fontSize: '13px'}}>
              <strong>Error:</strong> {errorMessage}
            </div>
          ) : null}

          {isCompleted && resultInfo ? (
            <div className={styles.successResult}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <h3 className={styles.successTitle}>Draft Rephrased PR Created!</h3>
              <p className={styles.successSubtitle}>
                PR <strong>#{resultInfo.number}</strong> ({resultInfo.title}) is now initialized with a draft rephrased review stack.
                {resultInfo.reviewRoundId ? (
                  <span>
                    {' '}Immutable Review Round: <code>{resultInfo.reviewRoundId}</code>.
                  </span>
                ) : null}
              </p>
              <div style={{display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center'}}>
                <Link href={`/${owner}/${repo}/pulls/${resultInfo.number}/overview`}>
                  <Button variant="primary" leadingVisual={DiffIcon}>
                    Open PR #{resultInfo.number} Overview
                  </Button>
                </Link>
                <Button variant="secondary" onClick={handleClose}>
                  Done / View Pull Requests
                </Button>
              </div>
            </div>
          ) : isSubmitting ? (
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '24px 0'}}>
              <Spinner size="medium" />
              <Text style={{fontSize: '14px', color: 'var(--fgColor-default, #1f2328)'}}>
                Importing PR #{prNumberInput} & initializing draft rephrased commits stack…
              </Text>
            </div>
          ) : (
            <>
              {/* Quick suggestions */}
              <div className={styles.section}>
                <span className={styles.sectionLabel}>Quick Suggestions (Known QNN PRs)</span>
                <div className={styles.presetChips}>
                  {QUICK_SUGGESTIONS.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      className={styles.presetChip}
                      onClick={() => handleSelectSuggestion(s)}
                    >
                      <GitPullRequestIcon size={12} />
                      #{s.number}
                    </button>
                  ))}
                </div>
              </div>

              {/* PR number input */}
              <div className={styles.inputGroup}>
                <label htmlFor="pr-num-input" className={styles.inputLabel}>
                  Pull Request Number:
                </label>
                <input
                  id="pr-num-input"
                  type="number"
                  min={1}
                  className={styles.inputField}
                  value={prNumberInput}
                  onChange={(e) => setPrNumberInput(e.target.value ? parseInt(e.target.value, 10) : '')}
                  placeholder="e.g. 32711"
                  autoFocus
                />
                <p className={styles.inputHelper}>
                  Enter the PR number from upstream {owner}/{repo}.
                </p>
              </div>

              {/* Title input */}
              <div className={styles.inputGroup}>
                <label htmlFor="pr-title-input" className={styles.inputLabel}>
                  PR / Patch Title (Optional):
                </label>
                <input
                  id="pr-title-input"
                  type="text"
                  className={styles.inputField}
                  value={prTitleInput}
                  onChange={(e) => setPrTitleInput(e.target.value)}
                  placeholder="e.g. session: deduplicate AutoEP custom-op domains"
                />
                <p className={styles.inputHelper}>
                  A descriptive title for the rephrased review round.
                </p>
              </div>
            </>
          )}
        </div>

        {!isCompleted && !isSubmitting && (
          <footer className={styles.modalFooter}>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leadingVisual={GitPullRequestIcon}
              onClick={handleCreateDraftPr}
              disabled={!prNumberInput}
            >
              Create Draft Rephrased PR
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
