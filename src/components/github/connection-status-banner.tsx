'use client'

import type {GitHubConnectionState} from '@/fixtures/github/types'
import {DatabaseIcon, Label, ShieldCheckIcon, Text} from './ui'
import styles from './connection-status-banner.module.css'

interface ConnectionStatusBannerProps {
  activeState: GitHubConnectionState
  onStateChange?: (state: GitHubConnectionState) => void
  compact?: boolean
}

export function ConnectionStatusBanner({
  activeState,
  onStateChange,
  compact = false,
}: ConnectionStatusBannerProps) {
  const states: Array<{id: GitHubConnectionState; label: string}> = [
    {id: 'connected', label: 'Connected'},
    {id: 'disconnected', label: 'Disconnected'},
    {id: 'installation-required', label: 'Install required'},
    {id: 'empty', label: 'Empty'},
    {id: 'access-denied', label: 'Access denied'},
    {id: 'rate-limited', label: 'Rate limited'},
    {id: 'loading', label: 'Loading'},
  ]

  return (
    <aside
      className={`${styles.banner} ${compact ? styles.compact : ''}`}
      aria-label="Fixture synchronization status and mode simulator"
    >
      <div className={styles.statusRow}>
        <div className={styles.statusBadgeGroup}>
          <Label variant="accent" className={styles.fixtureLabel}>
            <DatabaseIcon size={14} /> Fixture mode
          </Label>
          <span className={styles.securityNote}>
            <ShieldCheckIcon size={14} className={styles.securityIcon} />
            Read-only · No outbound GitHub mutations · No live credentials required
          </span>
        </div>

        <div className={styles.activeStateIndicator}>
          <span className={styles.stateDot} data-state={activeState} aria-hidden="true" />
          <Text className={styles.stateText}>
            Simulated state: <strong>{activeState}</strong>
          </Text>
        </div>
      </div>

      {onStateChange ? (
        <div className={styles.switcherRow}>
          <span className={styles.switcherLabel}>Simulate connection state:</span>
          <div className={styles.buttonGroup} role="group" aria-label="Simulate connection state">
            {states.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.stateButton} ${
                  activeState === st.id ? styles.activeStateButton : ''
                }`}
                onClick={() => onStateChange(st.id)}
                aria-pressed={activeState === st.id}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  )
}
