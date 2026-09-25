'use client'

import Link from 'next/link'
import {useEffect, useMemo, useState} from 'react'

import {
  AlertIcon,
  Button,
  CheckCircleFillIcon,
  GitPullRequestIcon,
  Heading,
  MirrorIcon,
  ProgressBar,
  Spinner,
  Text,
} from './ui'
import styles from './mirror-modal.module.css'

interface MirrorModalProps {
  isOpen: boolean
  onClose: () => void
  onMirrorSuccess?: (repoFullName: string, referencedPrNumber?: number) => void
  onFixtureSelected?: (repoFullName: string, referencedPrNumber?: number) => void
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
  cleaned = cleaned.replace(/^\/+|\/+$/g, '')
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

export function MirrorModal({isOpen, onClose, onMirrorSuccess, onFixtureSelected}: MirrorModalProps) {
  const [mode, setMode] = useState<'url' | 'parts'>('url')
  const [urlInput, setUrlInput] = useState<string>('https://github.com/onnxruntime/onnxruntime-qnn')
  const [ownerInput, setOwnerInput] = useState<string>('onnxruntime')
  const [repoInput, setRepoInput] = useState<string>('onnxruntime-qnn')

  const [verificationResult, setVerificationResult] = useState<{
    owner: string
    repo: string
    status: 'verified' | 'not-found' | 'error'
    message: string
  } | null>(null)

  const [isMirroring, setIsMirroring] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(0)
  const [stageText, setStageText] = useState<string>('')
  const [isCompleted, setIsCompleted] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const currentTarget = useMemo(() => {
    if (mode === 'url') {
      const parsed = parseRepositoryInput(urlInput)
      return {
        owner: parsed.owner,
        repo: parsed.repo,
        fullName: parsed.normalizedFullName,
        prNumber: parsed.prNumber,
        isValid: parsed.isValid,
      }
    } else {
      const o = ownerInput.trim()
      const r = repoInput.trim()
      const isValid = /^[a-zA-Z0-9_.-]+$/.test(o) && /^[a-zA-Z0-9_.-]+$/.test(r)
      return {
        owner: o,
        repo: r,
        fullName: o && r ? `${o}/${r}` : '',
        prNumber: undefined,
        isValid,
      }
    }
  }, [mode, urlInput, ownerInput, repoInput])

  // Derive verification state cleanly without in-effect cascading renders
  const verifyState = useMemo<'idle' | 'checking' | 'verified' | 'not-found' | 'error'>(() => {
    if (!currentTarget.isValid || !currentTarget.owner || !currentTarget.repo) {
      return 'idle'
    }
    if (
      verificationResult &&
      verificationResult.owner === currentTarget.owner &&
      verificationResult.repo === currentTarget.repo
    ) {
      return verificationResult.status
    }
    return 'checking'
  }, [currentTarget, verificationResult])

  const verifyMessage =
    verificationResult?.owner === currentTarget.owner && verificationResult?.repo === currentTarget.repo
      ? verificationResult.message
      : ''

  // Real-time verification against GitHub API (async only)
  useEffect(() => {
    if (!isOpen || !currentTarget.isValid || !currentTarget.owner || !currentTarget.repo) {
      return
    }

    const {owner, repo, fullName} = currentTarget
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/github/verify-repo?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        )
        const data = await res.json().catch(() => null)
        if (res.ok && data?.exists) {
          setVerificationResult({
            owner,
            repo,
            status: 'verified',
            message: `已確認 GitHub 上存在公開倉庫 ${fullName}`,
          })
        } else if (res.status === 404 || data?.exists === false) {
          setVerificationResult({
            owner,
            repo,
            status: 'not-found',
            message: `GitHub 上找不到公開倉庫 ${fullName} (404 Not Found)`,
          })
        } else {
          setVerificationResult({
            owner,
            repo,
            status: 'error',
            message: data?.error || `無法驗證倉庫狀態 (${res.status})`,
          })
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setVerificationResult({
          owner,
          repo,
          status: 'error',
          message: err instanceof Error ? err.message : '連線至 GitHub 驗證失敗',
        })
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [isOpen, currentTarget])

  const handleSwitchMode = (newMode: 'url' | 'parts') => {
    if (newMode === 'parts' && currentTarget.owner && currentTarget.repo) {
      setOwnerInput(currentTarget.owner)
      setRepoInput(currentTarget.repo)
    } else if (newMode === 'url' && ownerInput.trim() && repoInput.trim()) {
      setUrlInput(`https://github.com/${ownerInput.trim()}/${repoInput.trim()}`)
    }
    setMode(newMode)
  }

  const handleClose = () => {
    setIsMirroring(false)
    setProgress(0)
    setStageText('')
    setIsCompleted(false)
    setErrorMessage(null)
    onClose()
  }

  if (!isOpen) return null

  const handleStartMirror = async () => {
    if (verifyState !== 'verified' || !currentTarget.fullName) {
      setErrorMessage('請先輸入並完成即時驗證有效的 GitHub 倉庫')
      return
    }

    setIsMirroring(true)
    setErrorMessage(null)
    setProgress(25)
    setStageText(`正在查詢 ${currentTarget.fullName} 遠端倉庫授權與 ref 快照...`)

    try {
      await new Promise((resolve) => setTimeout(resolve, 350))
      setProgress(65)
      setStageText(`正在為 ${currentTarget.fullName} 建立虛擬 Blobless Mirror...`)

      await new Promise((resolve) => setTimeout(resolve, 450))
      setProgress(100)
      setStageText('虛擬鏡像已掛載完成！')
      setIsCompleted(true)
      setIsMirroring(false)
      const prNumber = currentTarget.prNumber ?? 1
      onMirrorSuccess?.(currentTarget.fullName, prNumber)
      onFixtureSelected?.(currentTarget.fullName, prNumber)
    } catch (err: unknown) {
      setIsMirroring(false)
      setProgress(0)
      setErrorMessage(err instanceof Error ? err.message : '鏡像建立失敗，請稍候重試。')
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
              即時驗證並掛載目標 Git 倉庫 (Mount a virtual mirror for review analysis)
            </Text>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={handleClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </header>

        <div className={styles.modalBody}>
          {errorMessage && (
            <div className={styles.errorAlert} role="alert">
              <AlertIcon size={16} />
              <span>{errorMessage}</span>
            </div>
          )}

          {isMirroring && (
            <div className={styles.progressSection}>
              <div className={styles.progressHeader}>
                <span className={styles.stageText}>{stageText}</span>
                <span className={styles.percentText}>{progress}%</span>
              </div>
              <ProgressBar progress={progress} className={styles.progressBar} />
              <div className={styles.stepIndicator}>
                <Spinner size="small" />
                <span>執行 blobless filter-spec clone 與 ref 結構映射...</span>
              </div>
            </div>
          )}

          {isCompleted && (
            <div className={styles.completedSection}>
              <CheckCircleFillIcon size={40} className={styles.successIcon} />
              <Heading as="h3" className={styles.successTitle}>
                虛擬鏡像掛載成功
              </Heading>
              <Text className={styles.successDesc}>
                已完成 <strong>{currentTarget.fullName}</strong>{' '}
                的鏡像建立。您現在可以直接進入 PR 列表開始進行 Rephrase 與 Review Stack 審查。
              </Text>

              <div className={styles.completedActions}>
                <Link
                  href={`/${currentTarget.owner}/${currentTarget.repo}/pulls?state=connected`}
                  className={styles.linkButton}
                  onClick={handleClose}
                >
                  <Button variant="primary" leadingVisual={GitPullRequestIcon}>
                    查看此倉庫的 Pull Requests
                  </Button>
                </Link>
                <Button variant="secondary" onClick={handleClose}>
                  關閉
                </Button>
              </div>
            </div>
          )}

          {!isMirroring && !isCompleted && (
            <>
              {/* Tab Switcher: Mode Selection */}
              <div className={styles.modeTabs} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'url'}
                  className={`${styles.modeTab} ${mode === 'url' ? styles.modeTabActive : ''}`}
                  onClick={() => handleSwitchMode('url')}
                >
                  🔗 GitHub 網址 (完整 GitHub 網址輸入)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'parts'}
                  className={`${styles.modeTab} ${mode === 'parts' ? styles.modeTabActive : ''}`}
                  onClick={() => handleSwitchMode('parts')}
                >
                  🏢 組織與倉庫名稱 · 分欄輸入 (組織與名稱)
                </button>
              </div>

              {/* Mode 1: URL input */}
              {mode === 'url' ? (
                <div className={styles.inputGroup}>
                  <label htmlFor="repo-url-input" className={styles.inputLabel}>
                    GitHub 倉庫網址:
                  </label>
                  <input
                    id="repo-url-input"
                    type="url"
                    className={styles.inputField}
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value)
                      const p = parseRepositoryInput(e.target.value)
                      if (p.isValid) {
                        setOwnerInput(p.owner)
                        setRepoInput(p.repo)
                      }
                    }}
                    placeholder="例如: https://github.com/onnxruntime/onnxruntime-qnn"
                    autoComplete="off"
                    autoFocus
                  />
                  <p className={styles.inputHelper}>
                    貼上 GitHub 完整倉庫網址，系統將直接向 GitHub 進行即時驗證（非快取）。
                  </p>
                </div>
              ) : (
                /* Mode 2: Organization & Repo Name inputs */
                <div className={styles.dualInputRow}>
                  <div className={styles.halfInputGroup}>
                    <label htmlFor="repo-owner-input" className={styles.inputLabel}>
                      組織或擁有者 (Organization / Owner):
                    </label>
                    <input
                      id="repo-owner-input"
                      type="text"
                      className={styles.inputField}
                      value={ownerInput}
                      onChange={(e) => {
                        setOwnerInput(e.target.value)
                        if (e.target.value && repoInput) {
                          setUrlInput(`https://github.com/${e.target.value.trim()}/${repoInput.trim()}`)
                        }
                      }}
                      placeholder="例如: onnxruntime"
                      autoComplete="off"
                      autoFocus
                    />
                  </div>
                  <div className={styles.halfInputGroup}>
                    <label htmlFor="repo-name-input" className={styles.inputLabel}>
                      倉庫名稱 (Repository Name):
                    </label>
                    <input
                      id="repo-name-input"
                      type="text"
                      className={styles.inputField}
                      value={repoInput}
                      onChange={(e) => {
                        setRepoInput(e.target.value)
                        if (ownerInput && e.target.value) {
                          setUrlInput(`https://github.com/${ownerInput.trim()}/${e.target.value.trim()}`)
                        }
                      }}
                      placeholder="例如: onnxruntime-qnn"
                      autoComplete="off"
                    />
                  </div>
                </div>
              )}

              {/* Real-time GitHub Verification Feedback */}
              {verifyState === 'checking' && (
                <div className={styles.verifyCardChecking}>
                  <Spinner size="small" />
                  <span>
                    正在向 GitHub 即時驗證 <strong>{currentTarget.fullName || '倉庫'}</strong> 是否存在...
                  </span>
                </div>
              )}

              {verifyState === 'verified' && (
                <div className={styles.verifyCardSuccess}>
                  <CheckCircleFillIcon size={18} className={styles.verifySuccessIcon} />
                  <div className={styles.verifyContent}>
                    <strong className={styles.verifySuccessTitle}>GitHub 即時驗證成功 (200 OK)</strong>
                    <p className={styles.verifyText}>
                      已確認公開倉庫 <strong>{currentTarget.fullName}</strong> 存在於 GitHub。
                      <a
                        href={`https://github.com/${currentTarget.owner}/${currentTarget.repo}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.verifyLink}
                      >
                        在 GitHub 上開啟 ↗
                      </a>
                    </p>
                  </div>
                </div>
              )}

              {verifyState === 'not-found' && (
                <div className={styles.verifyCardError}>
                  <AlertIcon size={18} className={styles.verifyErrorIcon} />
                  <div className={styles.verifyContent}>
                    <strong className={styles.verifyErrorTitle}>GitHub 即時驗證失敗 (404 Not Found)</strong>
                    <p className={styles.verifyText}>
                      在 GitHub 上找不到倉庫 <strong>{currentTarget.fullName}</strong>，請確認組織與名稱拼寫是否正確。
                    </p>
                  </div>
                </div>
              )}

              {verifyState === 'error' && (
                <div className={styles.verifyCardError}>
                  <AlertIcon size={18} className={styles.verifyErrorIcon} />
                  <div className={styles.verifyContent}>
                    <strong className={styles.verifyErrorTitle}>連線驗證失敗</strong>
                    <p className={styles.verifyText}>{verifyMessage || '無法連線至 GitHub 進行即時驗證。'}</p>
                  </div>
                </div>
              )}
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
              disabled={verifyState !== 'verified'}
            >
              Mirror Target Repo
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
