'use client'

import {XCircleFillIcon} from '@primer/octicons-react'
import {Heading, Label, Text} from '@primer/react'

import {Octicon} from '@/components/octicon'
import type {SafeDiagnostic} from '@/server/reviewstack/errors'

interface BundleDiagnosticBannerProps {
  diagnostic: SafeDiagnostic
  onDismiss?: () => void
}

const DIAGNOSTIC_TITLES: Record<string, string> = {
  BUNDLE_EXTENSION_INVALID: 'Invalid file type',
  BUNDLE_TOO_LARGE: 'Bundle exceeds upload limit',
  ARCHIVE_INVALID: 'Malformed archive',
  ARCHIVE_LIMIT_EXCEEDED: 'Archive size limit exceeded',
  ARCHIVE_UNSAFE_MEMBER: 'Unsafe archive member',
  ARCHIVE_UNEXPECTED_MEMBER: 'Unexpected archive contents',
  SCHEMA_INVALID: 'Metadata schema error',
  PROTOCOL_UNSUPPORTED: 'Unsupported protocol version',
  SHA_BINDING_MISMATCH: 'Target SHA mismatch',
  CHECKSUM_MISMATCH: 'Member checksum verification failed',
  PATCH_SEQUENCE_INVALID: 'Inconsistent patch sequence',
  PATCH_APPLICATION_FAILED: 'Patch application failed',
  PATCH_OUTPUT_UNSAFE: 'Unsafe patch output',
  FINAL_TREE_MISMATCH: 'Head tree reconstruction mismatch',
  VALIDATION_INTERNAL_ERROR: 'Validation error',
}

export function BundleDiagnosticBanner({diagnostic, onDismiss}: BundleDiagnosticBannerProps) {
  const title = DIAGNOSTIC_TITLES[diagnostic.code] ?? 'Validation failed'
  const detailEntries = diagnostic.details ? Object.entries(diagnostic.details) : []

  return (
    <div className="bundle-diagnostic-banner" role="alert" aria-live="assertive">
      <div className="diagnostic-header">
        <div className="diagnostic-lead">
          <Octicon icon={XCircleFillIcon} className="diagnostic-icon danger-icon" size={20} />
          <div>
            <div className="diagnostic-title-line">
              <Heading as="h3" className="diagnostic-title">
                {title}
              </Heading>
              <Label variant="danger">{diagnostic.code}</Label>
            </div>
            <Text className="diagnostic-message">{diagnostic.message}</Text>
          </div>
        </div>
        {onDismiss ? (
          <button
            type="button"
            className="diagnostic-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss error notification"
          >
            ×
          </button>
        ) : null}
      </div>

      {detailEntries.length > 0 ? (
        <div className="diagnostic-details">
          <Text className="details-label">Diagnostic details (safe):</Text>
          <dl className="details-list">
            {detailEntries.map(([key, value]) => (
              <div className="detail-item" key={key}>
                <dt className="detail-key">{key}:</dt>
                <dd className="detail-value">
                  <code>{String(value)}</code>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </div>
  )
}
