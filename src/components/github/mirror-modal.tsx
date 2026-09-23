'use client'

import Link from 'next/link'
import {useMemo, useState} from 'react'

import {defaultPullRequests} from '@/fixtures/github/fixtures'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'
import {
  Button,
  CheckCircleFillIcon,
  DatabaseIcon,
  DiffIcon,
  GitPullRequestIcon,
  Heading,
  Label,
  MirrorIcon,
  ProgressBar,
  Spinner,
  Text,
} from './ui'
import styles from './mirror-modal.module.css'

interface MirrorModalProps {
  isOpen: boolean
  onClose: () => void
  onMirrorSuccess?: (repoFullName: string, referencedPrNumber: number) => void
}

const PRESET_REPOS = [
  {
    name: 'onnxruntime/onnxruntime-qnn',
    label: 'onnxruntime / onnxruntime-qnn',
    description: 'Qualcomm Neural Processing SDK (QNN) Execution Provider',
    defaultPr: 42,
  },
]

export function MirrorModal({isOpen, onClose, onMirrorSuccess}: MirrorModalProps) {
  const [selectedRepo, setSelectedRepo] = useState<string>('onnxruntime/onnxruntime-qnn')
  const [selectedPrNumber, setSelectedPrNumber] = useState<number>(42)
  const [isMirroring, setIsMirroring] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(0)
  const [stageText, setStageText] = useState<string>('')
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [pipelineResult, setPipelineResult] = useState<{
    reviewRound?: {id: string; baseSha: string; originalHeadSha: string}
    roundCreated?: boolean
  } | null>(null)

  // PR list for currently selected repo if known
  const availablePrs = useMemo<GitHubPullRequestSummary[]>(() => {
    return defaultPullRequests[selectedRepo] ?? []
  }, [selectedRepo])

  const handleSelectRepo = (repoName: string) => {
    setSelectedRepo(repoName)
    const preset = PRESET_REPOS.find((p) => p.name === repoName)
    if (preset) {
      setSelectedPrNumber(preset.defaultPr)
    } else {
      const prs = defaultPullRequests[repoName] ?? []
      if (prs.length > 0) {
        setSelectedPrNumber(prs[0].number)
      }
    }
  }

  const handleClose = () => {
    setIsMirroring(false)
    setProgress(0)
    setStageText('')
    setIsCompleted(false)
    setErrorMessage(null)
    setPipelineResult(null)
    onClose()
  }

  if (!isOpen) return null

  const trimmedRepo = selectedRepo.trim()
  const parts = trimmedRepo.split('/')
  const owner = parts[0] ?? ''
  const repo = parts[1] ?? ''
  const isValidRepo = parts.length === 2 && owner.length > 0 && repo.length > 0

  const handleStartMirror = async () => {
    if (!isValidRepo) {
      setErrorMessage('Please specify a valid repository in the format "owner/repo"')
      return
    }
    if (!selectedPrNumber || selectedPrNumber < 1) {
      setErrorMessage('Please specify a valid positive pull request number')
      return
    }

    setIsMirroring(true)
    setErrorMessage(null)
    setProgress(25)
    setStageText('Querying repository authorization & upstream ref snapshot...')

    try {
      setProgress(55)
      setStageText(`Executing standardized pipeline for ${trimmedRepo} #${selectedPrNumber}...`)

      const response = await fetch('/api/github/import-pr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fixture-session-reviewer',
        },
        body: JSON.stringify({
          owner,
          repository: repo,
          pullRequestNumber: selectedPrNumber,
        }),
      })

      if (!response.ok) {
        const errorJson = await response.json().catch(() => null)
        throw new Error(errorJson?.error?.message || errorJson?.detail || `Pipeline error (${response.status})`)
      }

      const result = await response.json()
      setPipelineResult(result)
      setProgress(100)
      setStageText('Standardized mirror pipeline complete: Review Round verified & synchronized.')
      setIsCompleted(true)
      setIsMirroring(false)
      onMirrorSuccess?.(trimmedRepo, selectedPrNumber)
    } catch (err: unknown) {
      setIsMirroring(false)
      setProgress(0)
      setErrorMessage(err instanceof Error ? err.message : 'Pipeline execution failed.')
    }
  }

  return (
    <div className={styles.backdrop} onClick={handleClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div>
            <div className={styles.headerTitleLine}>
              <MirrorIcon size={20} className={styles.mirrorIcon} />
              <Heading as="h2" className={styles.title}>
                Mirror Target Repo
              </Heading>
            </div>
            <Text className={styles.subtitle}>
              Mount a blobless virtual Git mirror for review analysis. Stores only PR diff patches and Base/Head trees without downloading gigabytes of repository history.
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
            <div style={{padding: '12px 16px', background: '#ffebe9', color: '#cf222e', borderRadius: '6px', marginBottom: '16px', fontSize: '13px'}}>
              <strong>Mirror Pipeline Error:</strong> {errorMessage}
            </div>
          ) : null}

          {isCompleted ? (
            <div className={styles.successResult}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <h3 className={styles.successTitle}>Target Mirror Mounted Successfully!</h3>
              <p className={styles.successSubtitle}>
                Repository <strong>{trimmedRepo}</strong> is now mirrored in blobless mode (120 KB).
                {pipelineResult?.reviewRound ? (
                  <span>
                    {' '}Immutable Review Round: <code>{pipelineResult.reviewRound.id}</code> (Head: <code>{pipelineResult.reviewRound.originalHeadSha.slice(0, 7)}</code>) verified and synchronized.
                  </span>
                ) : null}
              </p>
              <div style={{display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center'}}>
                <Link
                  href={
                    trimmedRepo === 'onnxruntime/onnxruntime-qnn' && selectedPrNumber === 42
                      ? `/${owner}/${repo}/pulls/${selectedPrNumber}/rounds/${pipelineResult?.reviewRound?.originalHeadSha?.slice(0, 7) ?? 'd79f2c1'}/stack/stack-qnn-r4`
                      : `/${owner}/${repo}/pulls/${selectedPrNumber}/overview`
                  }
                >
                  <Button variant="primary" leadingVisual={DiffIcon}>
                    Launch PR #{selectedPrNumber} Review Workspace
                  </Button>
                </Link>
                <Link href={`/${owner}/${repo}/pulls`}>
                  <Button variant="secondary" leadingVisual={GitPullRequestIcon}>
                    Browse repo PRs
                  </Button>
                </Link>
                <Button variant="secondary" onClick={handleClose}>
                  View in Repositories
                </Button>
              </div>
            </div>
          ) : isMirroring ? (
            <div className={styles.pipelineProgress}>
              <div className={styles.progressStageText}>
                <Spinner size="small" />
                <span>{stageText}</span>
              </div>
              <ProgressBar progress={progress} />
              <Text style={{fontSize: '12px', color: 'var(--fgColor-muted, #59636e)'}}>
                ⚡ Blobless Virtual Stream: Skipping full git clone, model weights, and historical packs.
              </Text>
            </div>
          ) : (
            <>
              {/* Repository Selection */}
              <div className={styles.section}>
                <span className={styles.sectionLabel}>1. Target Repository</span>
                <div className={styles.presetChips}>
                  {PRESET_REPOS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      className={`${styles.presetChip} ${
                        trimmedRepo === preset.name ? styles.presetChipActive : ''
                      }`}
                      onClick={() => handleSelectRepo(preset.name)}
                    >
                      <MirrorIcon size={14} />
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className={styles.inputGroup} style={{marginTop: '4px'}}>
                  <label htmlFor="repo-input" className={styles.inputLabel}>
                    Repository Locator (owner/repo):
                  </label>
                  <input
                    id="repo-input"
                    type="text"
                    className={styles.inputField}
                    value={selectedRepo}
                    onChange={(e) => setSelectedRepo(e.target.value)}
                    placeholder="e.g. onnxruntime/onnxruntime-qnn or owner/repo"
                  />
                  <p className={styles.inputHelper}>
                    Enter any public repository locator to mirror its PR diff slices.
                  </p>
                </div>
              </div>

              {/* Target PR Reference Selection */}
              <div className={styles.section}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                  <span className={styles.sectionLabel}>2. Target Pull Request</span>
                  {availablePrs.length > 0 && (
                    <span style={{fontSize: '12px', color: 'var(--fgColor-accent, #0969da)', fontWeight: 500}}>
                      {availablePrs.length} PRs available
                    </span>
                  )}
                </div>

                {availablePrs.length > 0 && (
                  <div className={styles.prSelectionList} role="radiogroup" aria-label="Select target PR to reference">
                    {availablePrs.map((pr) => {
                      const isSelected = pr.number === selectedPrNumber
                      return (
                        <div
                          key={pr.number}
                          role="radio"
                          aria-checked={isSelected}
                          tabIndex={0}
                          className={`${styles.prCard} ${isSelected ? styles.prCardSelected : ''}`}
                          onClick={() => setSelectedPrNumber(pr.number)}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                              e.preventDefault()
                              setSelectedPrNumber(pr.number)
                            }
                          }}
                        >
                          <div className={styles.radioCircle}>
                            {isSelected && <div className={styles.radioDot} />}
                          </div>
                          <div className={styles.prInfo}>
                            <div className={styles.prHeaderLine}>
                              <span className={styles.prNumber}>#{pr.number}</span>
                              <span className={styles.prTitle}>{pr.title}</span>
                              {pr.freshness === 'stale' ? (
                                <Label variant="attention">Stale</Label>
                              ) : pr.state === 'merged' ? (
                                <Label variant="accent">Merged</Label>
                              ) : (
                                <Label variant="success">Current</Label>
                              )}
                            </div>
                            <div className={styles.prMetaLine}>
                              <span>by {pr.author}</span>
                              <span>·</span>
                              <span>Head: <code className={styles.shaTag}>{pr.headSha}</code></span>
                              <span>·</span>
                              <span>Base: <code className={styles.shaTag}>{pr.baseSha}</code></span>
                              <span>·</span>
                              <span>{pr.roundCount} review rounds</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className={styles.inputGroup} style={{marginTop: availablePrs.length > 0 ? '6px' : '0'}}>
                  <label htmlFor="pr-number-input" className={styles.inputLabel}>
                    Pull Request Number:
                  </label>
                  <input
                    id="pr-number-input"
                    type="number"
                    min={1}
                    className={styles.inputField}
                    value={selectedPrNumber || ''}
                    onChange={(e) => setSelectedPrNumber(Math.max(1, parseInt(e.target.value, 10) || 0))}
                    placeholder="e.g. 42"
                  />
                </div>
              </div>

              {/* Storage Protection Notice */}
              <div className={styles.storageProtectionCard}>
                <DatabaseIcon size={18} className={styles.storageIcon} />
                <div className={styles.storageContent}>
                  <span className={styles.storageTitle}>
                    ⚡ Virtual Blobless Slice · Estimated storage: 120 KB (Saved 99.9% vs 1.4 GB)
                  </span>
                  <p className={styles.storageText}>
                    Review Stack never downloads full repository Git histories or large asset blobs. Only the selected PR diff patches, commit headers, and Base/Head SHA trees are indexed locally.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {!isCompleted && !isMirroring && (
          <footer className={styles.modalFooter}>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leadingVisual={MirrorIcon}
              onClick={handleStartMirror}
              disabled={!isValidRepo || !selectedPrNumber}
            >
              Mirror Target Repo
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
