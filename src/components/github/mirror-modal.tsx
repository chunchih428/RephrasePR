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
  onFixtureSelected?: (repoFullName: string, referencedPrNumber: number) => void
}

const PRESET_REPOS = [
  {
    name: 'onnxruntime/onnxruntime-qnn',
    label: 'onnxruntime / onnxruntime-qnn',
    description: 'Qualcomm Neural Processing SDK (QNN) Execution Provider',
    defaultPr: 42,
  },
  {
    name: 'octo-labs/checkout-platform',
    label: 'octo-labs / checkout-platform',
    description: 'High-throughput checkout orchestration',
    defaultPr: 184,
  },
]

export function MirrorModal({isOpen, onClose, onFixtureSelected}: MirrorModalProps) {
  const [selectedRepo, setSelectedRepo] = useState<string>('onnxruntime/onnxruntime-qnn')
  const [selectedPrNumber, setSelectedPrNumber] = useState<number>(42)
  const [isPreparing, setIsPreparing] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(0)
  const [stageText, setStageText] = useState<string>('')
  const [isCompleted, setIsCompleted] = useState<boolean>(false)

  // PR list for currently selected repo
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
    setIsPreparing(false)
    setProgress(0)
    setStageText('')
    setIsCompleted(false)
    onClose()
  }

  if (!isOpen) return null

  const selectedPr = availablePrs.find((p) => p.number === selectedPrNumber) ?? availablePrs[0]
  const [owner, repo] = selectedRepo.split('/')

  const handlePrepareFixture = () => {
    setIsPreparing(true)
    setProgress(25)
    setStageText('Loading deterministic repository fixture metadata...')

    setTimeout(() => {
      setProgress(55)
      setStageText(`Selecting fixture Base SHA ${selectedPr?.baseSha ?? '8a11b02'} & Head SHA ${selectedPr?.headSha ?? 'd79f2c1'}...`)

      setTimeout(() => {
        setProgress(85)
        setStageText(`Preparing the local review preview for PR #${selectedPrNumber}...`)

        setTimeout(() => {
          setProgress(100)
          setStageText('Local fixture preview is ready. No repository data was fetched.')
          setIsCompleted(true)
          setIsPreparing(false)
          onFixtureSelected?.(selectedRepo, selectedPrNumber)
        }, 350)
      }, 350)
    }, 350)
  }

  return (
    <div className={styles.backdrop} onClick={handleClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div>
            <div className={styles.headerTitleLine}>
              <MirrorIcon size={20} className={styles.mirrorIcon} />
              <Heading as="h2" className={styles.title}>
                Local repository fixture preview
              </Heading>
            </div>
            <Text className={styles.subtitle}>
              Preview the repository and pull-request experience with bundled local data. This prototype does not clone, fetch, cache, or prune repository data.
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
          {isCompleted ? (
            <div className={styles.successResult}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <h3 className={styles.successTitle}>Local fixture preview ready</h3>
              <p className={styles.successSubtitle}>
                The bundled fixture for <strong>{selectedRepo}</strong> and PR #{selectedPrNumber} is selected. No remote repository was contacted and no mirror or cache was created.
              </p>
              <div style={{display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center'}}>
                <Link href={`/${owner}/${repo}/pulls/${selectedPrNumber}/overview`}>
                  <Button variant="primary" leadingVisual={DiffIcon}>
                    Launch PR #{selectedPrNumber} Review Workspace
                  </Button>
                </Link>
                <Link href={`/${owner}/${repo}/pulls`}>
                  <Button variant="secondary" leadingVisual={GitPullRequestIcon}>
                    Browse all repo PRs
                  </Button>
                </Link>
              </div>
            </div>
          ) : isPreparing ? (
            <div className={styles.pipelineProgress}>
              <div className={styles.progressStageText}>
                <Spinner size="small" />
                <span>{stageText}</span>
              </div>
              <ProgressBar progress={progress} />
              <Text style={{fontSize: '12px', color: 'var(--fgColor-muted, #59636e)'}}>
                UI preview only: every displayed value comes from bundled fixture data.
              </Text>
            </div>
          ) : (
            <>
              {/* Repository Selection */}
              <div className={styles.section}>
                <span className={styles.sectionLabel}>1. Target Repository Preset</span>
                <div className={styles.presetChips}>
                  {PRESET_REPOS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      className={`${styles.presetChip} ${
                        selectedRepo === preset.name ? styles.presetChipActive : ''
                      }`}
                      onClick={() => handleSelectRepo(preset.name)}
                    >
                      <MirrorIcon size={14} />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target PR Reference Selection */}
              <div className={styles.section}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                  <span className={styles.sectionLabel}>2. Select Target PR to Reference (一鍵選擇對照 PR)</span>
                  <span style={{fontSize: '12px', color: 'var(--fgColor-accent, #0969da)', fontWeight: 500}}>
                    {availablePrs.length} PRs available
                  </span>
                </div>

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
              </div>

              {/* Prototype boundary notice */}
              <div className={styles.storageProtectionCard}>
                <DatabaseIcon size={18} className={styles.storageIcon} />
                <div className={styles.storageContent}>
                  <span className={styles.storageTitle}>
                    Local fixture only · No storage operation
                  </span>
                  <p className={styles.storageText}>
                    This control changes only the in-memory fixture selection for the current page. Production repository ingestion and storage are outside this prototype.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {!isCompleted && !isPreparing && (
          <footer className={styles.modalFooter}>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leadingVisual={MirrorIcon}
              onClick={handlePrepareFixture}
            >
              {`Preview fixture PR #${selectedPrNumber}`}
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
