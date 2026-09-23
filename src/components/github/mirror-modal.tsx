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

export function parseRepositoryInput(input: string): {
  owner: string
  repo: string
  normalizedFullName: string
  prNumber?: number
  isValid: boolean
} {
  let cleaned = input.trim()
  if (!cleaned) {
    return {owner: '', repo: '', normalizedFullName: '', isValid: false}
  }

  cleaned = cleaned.replace(/^https?:\/\//i, '')
  cleaned = cleaned.replace(/^github\.com\//i, '')
  cleaned = cleaned.replace(/\.git$/i, '')
  cleaned = cleaned.replace(/^\/+|\/+$/g, '')

  const parts = cleaned.split('/').map((s) => s.trim()).filter(Boolean)

  // PR URL format: owner/repo/pull/12345
  if (parts.length >= 4 && parts[2]?.toLowerCase() === 'pull' && parts[0] && parts[1]) {
    const prNum = parseInt(parts[3], 10)
    const res: {
      owner: string
      repo: string
      normalizedFullName: string
      prNumber?: number
      isValid: boolean
    } = {
      owner: parts[0],
      repo: parts[1],
      normalizedFullName: `${parts[0]}/${parts[1]}`,
      isValid: true,
    }
    if (Number.isFinite(prNum) && prNum > 0) {
      res.prNumber = prNum
    }
    return res
  }

  if (parts.length === 2 && parts[0] && parts[1]) {
    return {
      owner: parts[0],
      repo: parts[1],
      normalizedFullName: `${parts[0]}/${parts[1]}`,
      isValid: true,
    }
  }

  if (parts.length === 1 && parts[0]) {
    return {
      owner: 'onnxruntime',
      repo: parts[0],
      normalizedFullName: `onnxruntime/${parts[0]}`,
      isValid: true,
    }
  }

  return {owner: '', repo: '', normalizedFullName: '', isValid: false}
}

const PRESET_REPOS = [
  {
    name: 'onnxruntime/onnxruntime-qnn',
    label: 'onnxruntime / onnxruntime-qnn',
    description: 'Qualcomm Neural Processing SDK (QNN) Execution Provider',
    defaultPr: 32266,
  },
]

export function MirrorModal({isOpen, onClose, onMirrorSuccess}: MirrorModalProps) {
  const [selectedRepo, setSelectedRepo] = useState<string>('onnxruntime/onnxruntime-qnn')
  const [selectedPrNumber, setSelectedPrNumber] = useState<number>(32266)
  const [isMirroring, setIsMirroring] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(0)
  const [stageText, setStageText] = useState<string>('')
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [pipelineResult, setPipelineResult] = useState<{
    reviewRound?: {id: string; baseSha: string; originalHeadSha: string}
    roundCreated?: boolean
  } | null>(null)

  const parsedRepo = useMemo(() => parseRepositoryInput(selectedRepo), [selectedRepo])

  // PR list for currently selected repo if known
  const availablePrs = useMemo<GitHubPullRequestSummary[]>(() => {
    return defaultPullRequests[parsedRepo.normalizedFullName] ?? []
  }, [parsedRepo.normalizedFullName])

  const handleSelectRepo = (repoName: string) => {
    setSelectedRepo(repoName)
    const preset = PRESET_REPOS.find((p) => p.name === repoName)
    if (preset) {
      setSelectedPrNumber(preset.defaultPr)
    } else {
      const prs = defaultPullRequests[repoName] ?? []
      if (prs.length > 0) {
        setSelectedPrNumber(prs[0].number)
      } else {
        setSelectedPrNumber(1)
      }
    }
  }

  const handleRepoInputChange = (val: string) => {
    setSelectedRepo(val)
    const parsed = parseRepositoryInput(val)
    if (parsed.prNumber) {
      setSelectedPrNumber(parsed.prNumber)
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

  const handleStartMirror = async () => {
    if (!parsedRepo.isValid) {
      setErrorMessage('請輸入有效的 GitHub 倉庫名稱（格式為 owner/repo，例如 onnxruntime/onnxruntime-qnn，或直接貼上 GitHub 網址）')
      return
    }
    if (!selectedPrNumber || selectedPrNumber < 1) {
      setErrorMessage('請選擇或輸入有效的 Pull Request 編號（例如 32266）')
      return
    }

    setIsMirroring(true)
    setErrorMessage(null)
    setProgress(25)
    setStageText('正在查詢遠端倉庫授權與 ref 快照...')

    try {
      setProgress(55)
      setStageText(`正在為 ${parsedRepo.normalizedFullName} #${selectedPrNumber} 建立虛擬 Blobless Mirror...`)

      const response = await fetch('/api/github/import-pr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fixture-session-reviewer',
        },
        body: JSON.stringify({
          owner: parsedRepo.owner,
          repository: parsedRepo.repo,
          pullRequestNumber: selectedPrNumber,
        }),
      })

      if (!response.ok) {
        const errorJson = await response.json().catch(() => null)
        throw new Error(errorJson?.error?.message || errorJson?.detail || `鏡像流程失敗 (${response.status})`)
      }

      const result = await response.json()
      setPipelineResult(result)
      setProgress(100)
      setStageText('虛擬鏡像已掛載完成，Review Round 與變更切片同步成功！')
      setIsCompleted(true)
      setIsMirroring(false)
      onMirrorSuccess?.(parsedRepo.normalizedFullName, selectedPrNumber)
    } catch (err: unknown) {
      setIsMirroring(false)
      setProgress(0)
      setErrorMessage(err instanceof Error ? err.message : '鏡像建立失敗，請確認倉庫與 PR 編號。')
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
              <strong>鏡像提示：</strong> {errorMessage}
            </div>
          ) : null}

          {isCompleted ? (
            <div className={styles.successResult}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <h3 className={styles.successTitle}>Target Mirror Mounted Successfully!</h3>
              <p className={styles.successSubtitle}>
                Repository <strong>{parsedRepo.normalizedFullName}</strong> is now mirrored in blobless mode (120 KB).
                {pipelineResult?.reviewRound ? (
                  <span>
                    {' '}Immutable Review Round: <code>{pipelineResult.reviewRound.id}</code> (Head: <code>{pipelineResult.reviewRound.originalHeadSha.slice(0, 7)}</code>) verified and synchronized.
                  </span>
                ) : null}
              </p>
              <div style={{display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap', justifyContent: 'center'}}>
                <Link href={`/${parsedRepo.owner}/${parsedRepo.repo}/pulls`}>
                  <Button variant="primary" leadingVisual={GitPullRequestIcon}>
                    前往 PR 列表 (View Pull Requests)
                  </Button>
                </Link>
                <Link
                  href={
                    parsedRepo.normalizedFullName === 'onnxruntime/onnxruntime-qnn' && selectedPrNumber === 42
                      ? `/${parsedRepo.owner}/${parsedRepo.repo}/pulls/${selectedPrNumber}/rounds/${pipelineResult?.reviewRound?.originalHeadSha?.slice(0, 7) ?? 'd79f2c1'}/stack/stack-qnn-r4`
                      : `/${parsedRepo.owner}/${parsedRepo.repo}/pulls/${selectedPrNumber}/overview`
                  }
                >
                  <Button variant="secondary" leadingVisual={DiffIcon}>
                    檢視 PR #{selectedPrNumber} 詳情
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
                        parsedRepo.normalizedFullName === preset.name ? styles.presetChipActive : ''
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
                    目標倉庫名稱或 GitHub 網址 (Repository Locator or GitHub URL):
                  </label>
                  <input
                    id="repo-input"
                    type="text"
                    className={styles.inputField}
                    value={selectedRepo}
                    onChange={(e) => handleRepoInputChange(e.target.value)}
                    placeholder="例如: https://github.com/microsoft/onnxruntime 或 owner/repo"
                  />
                  <p className={styles.inputHelper}>
                    支援直接貼上 GitHub 完整倉庫網址、PR 網址（如 https://github.com/.../pull/123）或 owner/repo。
                  </p>
                  {selectedRepo.trim().length > 0 && (
                    <div>
                      <p style={{fontSize: '12px', marginTop: '4px', color: parsedRepo.isValid ? '#1a7f37' : '#cf222e'}}>
                        {parsedRepo.isValid
                          ? `✓ 目標倉庫: ${parsedRepo.normalizedFullName}`
                          : '⚠ 請輸入有效的倉庫格式 (例如 owner/repo 或貼上 GitHub 網址)'}
                      </p>
                      {parsedRepo.prNumber && (
                        <p style={{fontSize: '12px', marginTop: '2px', color: '#0969da', fontWeight: 500}}>
                          ℹ 已自動從網址識別 PR #{parsedRepo.prNumber}
                        </p>
                      )}
                    </div>
                  )}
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
                    placeholder="e.g. 32266"
                  />
                  {selectedPrNumber > 0 && (
                    <p style={{fontSize: '12px', marginTop: '4px', color: '#1a7f37'}}>
                      ✓ 目標 PR: #{selectedPrNumber}
                    </p>
                  )}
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
            >
              Mirror Target Repo
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
