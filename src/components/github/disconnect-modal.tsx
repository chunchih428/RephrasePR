'use client'

import {AlertIcon, Button, Heading} from './ui'
import styles from './disconnect-modal.module.css'

export interface DisconnectModalProps {
  isOpen: boolean
  repoFullName: string
  onClose: () => void
  onConfirm: () => void
}

export function DisconnectModal({
  isOpen,
  repoFullName,
  onClose,
  onConfirm,
}: DisconnectModalProps) {
  if (!isOpen) return null

  return (
    <div
      className={styles.backdrop}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="disconnect-modal-title"
    >
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.modalHeader}>
          <div className={styles.headerTitleLine}>
            <AlertIcon size={18} className={styles.warningIcon} />
            <Heading as="h2" id="disconnect-modal-title" className={styles.title}>
              Disconnect Mirrored Repository
            </Heading>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </header>

        <div className={styles.modalBody}>
          <p className={styles.message}>
            Are you sure you want to disconnect <strong>{repoFullName}</strong>?
            This will unmount the local virtual mirror and purge cached review data and custom pull request drafts from your session.
          </p>

          <div className={styles.warningBox}>
            <span>⚠️</span>
            <span>
              This will remove the repository from your connected list. You can re-mount this repository at any time via <strong>+ Mirror Target Repo</strong>.
            </span>
          </div>
        </div>

        <footer className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
          >
            Disconnect Repository
          </Button>
        </footer>
      </div>
    </div>
  )
}
