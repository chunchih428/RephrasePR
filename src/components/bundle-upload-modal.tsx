'use client'

import {
  CheckCircleFillIcon,
  FileZipIcon,
  UploadIcon,
  XIcon,
} from '@primer/octicons-react'
import {
  Button,
  Heading,
  IconButton,
  ProgressBar,
  Spinner,
  Text,
} from '@primer/react'
import Link from 'next/link'
import {useEffect, useRef, useState, type DragEvent, type ChangeEvent} from 'react'

import {Octicon} from '@/components/octicon'
import {BundleDiagnosticBanner} from './bundle-diagnostic-banner'
import type {SafeDiagnostic} from '@/server/reviewstack/errors'

const MAX_BUNDLE_BYTES = 10 * 1024 * 1024 // 10 MiB

interface BundleUploadModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (details: {bundleName: string; size: number}) => void
  showExampleBundle?: boolean
  uploadEndpoint?: string
}

type UploadState = 'idle' | 'validating' | 'verified' | 'error'

interface AttemptResponse {
  attemptId: string
  state: 'quarantined' | 'validating' | 'verified' | 'invalid'
  reviewUrl?: string
  diagnostic?: SafeDiagnostic
  target?: {
    repository: string
    pullRequestNumber: number
    baseSha: string
    originalHeadSha: string
  }
  error?: {code: string; message: string}
}

export function BundleUploadModal({
  isOpen,
  onClose,
  onSuccess,
  showExampleBundle = true,
  uploadEndpoint = '/api/fixture/review-stacks',
}: BundleUploadModalProps) {
  const [dragOver, setDragOver] = useState(false)
  const [uploadState, setUploadState] = useState<UploadState>('idle')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [diagnostic, setDiagnostic] = useState<SafeDiagnostic | null>(null)
  const [reviewUrl, setReviewUrl] = useState<string | null>(null)
  const [targetLabel, setTargetLabel] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  if (!isOpen) return null

  function reset() {
    setUploadState('idle')
    setSelectedFile(null)
    setDiagnostic(null)
    setReviewUrl(null)
    setTargetLabel(null)
    setDragOver(false)
    abortRef.current?.abort()
    abortRef.current = null
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function validateFile(file: File) {
    setSelectedFile(file)
    setDiagnostic(null)

    if (!file.name.toLowerCase().endsWith('.reviewstack')) {
      setUploadState('error')
      setDiagnostic({
        code: 'BUNDLE_EXTENSION_INVALID',
        message: 'The uploaded file must have a .reviewstack extension.',
        details: {fileName: file.name},
      })
      return
    }

    if (file.size > MAX_BUNDLE_BYTES) {
      setUploadState('error')
      setDiagnostic({
        code: 'BUNDLE_TOO_LARGE',
        message: 'The bundle exceeds the upload limit of 10 MiB.',
        details: {
          fileSize: `${Math.round(file.size / (1024 * 1024) * 10) / 10} MiB`,
          limit: '10 MiB',
        },
      })
      return
    }

    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller
    setUploadState('validating')
    try {
      const upload = await fetch(uploadEndpoint, {
        method: 'POST',
        body: file,
        headers: {
          'Content-Type': 'application/vnd.reviewstack+zip',
          'X-ReviewStack-Filename': encodeURIComponent(file.name),
        },
        signal: controller.signal,
      })
      const submitted = (await upload.json()) as AttemptResponse
      if (!upload.ok) {
        throw submitted.error ?? {
          code: 'VALIDATION_INTERNAL_ERROR',
          message: 'The upload could not be accepted.',
        }
      }

      for (let poll = 0; poll < 45; poll += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, poll === 0 ? 100 : 750))
        const response = await fetch(`/api/fixture/review-stacks/${submitted.attemptId}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const attempt = (await response.json()) as AttemptResponse
        if (!response.ok) {
          throw attempt.error ?? {
            code: 'VALIDATION_INTERNAL_ERROR',
            message: 'Validation status could not be loaded.',
          }
        }
        if (attempt.target) {
          setTargetLabel(
            `${attempt.target.repository} #${attempt.target.pullRequestNumber} · ${attempt.target.baseSha.slice(0, 7)} → ${attempt.target.originalHeadSha.slice(0, 7)}`,
          )
        }
        if (attempt.state === 'invalid') {
          setDiagnostic(
            attempt.diagnostic ?? {
              code: 'VALIDATION_INTERNAL_ERROR',
              message: 'The bundle did not pass validation.',
            },
          )
          setUploadState('error')
          return
        }
        if (attempt.state === 'verified' && attempt.reviewUrl) {
          setReviewUrl(attempt.reviewUrl)
          setUploadState('verified')
          onSuccess?.({bundleName: file.name, size: file.size})
          return
        }
      }
      throw {
        code: 'VALIDATION_INTERNAL_ERROR',
        message: 'Validation did not finish within the local 30-second worker limit.',
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const safe = error as {code?: string; message?: string}
      setDiagnostic({
        code: (safe.code as SafeDiagnostic['code']) ?? 'VALIDATION_INTERNAL_ERROR',
        message: safe.message ?? 'The bundle could not be validated.',
      })
      setUploadState('error')
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      validateFile(file)
    }
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      validateFile(file)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="bundle-upload-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-dialog-title"
      >
        <div className="dialog-header">
          <div className="dialog-title-line">
            <Octicon icon={UploadIcon} size={20} />
            <Heading as="h2" id="upload-dialog-title" className="dialog-heading">
              Upload Review Stack
            </Heading>
          </div>
          <IconButton
            aria-label="Close upload dialog"
            icon={XIcon}
            size="small"
            variant="invisible"
            onClick={handleClose}
          />
        </div>

        <div className="dialog-body">
          {diagnostic ? (
            <div className="dialog-alert-area">
              <BundleDiagnosticBanner diagnostic={diagnostic} />
            </div>
          ) : null}

          {uploadState === 'idle' || uploadState === 'error' ? (
            <div
              className={`dropzone${dragOver ? ' drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <Octicon icon={FileZipIcon} size={40} className="dropzone-icon" />
              <div className="dropzone-text">
                <strong>Drag and drop your .reviewstack bundle here</strong>
                <Text className="muted-caption">
                  Maximum bundle size: 10 MiB. Accepts protocol version 1.0.
                </Text>
              </div>
              <label className="file-input-label">
                <Button as="span" variant="primary">
                  Select file
                </Button>
                <input
                  type="file"
                  accept=".reviewstack"
                  className="visually-hidden"
                  onChange={onFileChange}
                />
              </label>
              {showExampleBundle ? (
                <Link href="/api/fixture/review-stacks/example" className="inline-link">
                  Download the valid fixture bundle
                </Link>
              ) : null}
            </div>
          ) : null}

          {uploadState === 'validating' ? (
            <div className="validation-progress-view" aria-live="polite">
              <Spinner size="medium" />
              <div className="progress-info">
                <strong>Verifying Review Stack bundle...</strong>
                <Text className="muted-caption">
                  Checking archive structure, JSON manifest, and Git tree reconstruction.
                </Text>
                {selectedFile ? (
                  <span className="file-tag">
                    <code>{selectedFile.name}</code> (
                    {Math.round(selectedFile.size / 1024)} KB)
                  </span>
                ) : null}
                {targetLabel ? <span className="file-tag">{targetLabel}</span> : null}
              </div>
              <ProgressBar progress={65} />
            </div>
          ) : null}

          {uploadState === 'verified' ? (
            <div className="verification-success-view" aria-live="polite">
              <Octicon icon={CheckCircleFillIcon} size={48} className="success-icon" />
              <div className="success-text">
                <Heading as="h3" className="success-title">
                  Final Tree Reconstructed & Verified
                </Heading>
                <Text className="muted-caption">
                  All sequential commits applied cleanly. Reconstructed tree matches original PR Head.
                </Text>
                {selectedFile ? (
                  <span className="file-tag">
                    <code>{selectedFile.name}</code> · Verified
                  </span>
                ) : null}
              </div>
              {reviewUrl ? (
                <Link href={reviewUrl}>
                  <Button variant="primary">Preview Review Stack</Button>
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="dialog-footer">
          <Text className="muted-caption">
            Uploaded archives are checked in an isolated worker without external code execution.
          </Text>
          {uploadState === 'error' ? (
            <Button onClick={reset}>Try another file</Button>
          ) : (
            <Button onClick={handleClose}>
              {uploadState === 'verified' ? 'Done' : 'Cancel'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
