'use client'

import {CheckCircleFillIcon} from '@primer/octicons-react'
import {Button, CounterLabel, Heading, Label} from '@primer/react'

import {Octicon} from '@/components/octicon'
import type {StackRevisionSummary, StackRevisionValidation} from './types'
import styles from './stack-revision-switcher.module.css'

const validationCopy: Record<StackRevisionValidation, string> = {
  verified: 'Verified',
}

function ValidationLabel({state}: {state: StackRevisionValidation}) {
  return <Label variant="success"><Octicon icon={CheckCircleFillIcon} /> {validationCopy[state]}</Label>
}

export interface StackRevisionSwitcherProps {
  revisions: StackRevisionSummary[]
  selectedRevisionId: string
  activeRevisionId?: string
  canActivate: boolean
  onPreview: (revisionId: string) => void
  onMakeActive: (revisionId: string) => void
}

export function StackRevisionSwitcher({
  revisions,
  selectedRevisionId,
  activeRevisionId,
  canActivate,
  onPreview,
  onMakeActive,
}: StackRevisionSwitcherProps) {
  const selected = revisions.find((revision) => revision.id === selectedRevisionId)
  const selectedHasActivity = (selected?.reviewActivityCount ?? 0) > 0

  return (
    <section className={styles.root} aria-labelledby="revision-switcher-title">
      <header className={styles.header}>
        <Heading as="h2" id="revision-switcher-title">Stack revisions</Heading>
        <CounterLabel>{revisions.length}</CounterLabel>
      </header>
      <ul className={styles.list}>
        {revisions.map((revision) => {
          const isSelected = revision.id === selectedRevisionId
          const isActive = revision.id === activeRevisionId
          const canMakeActive = canActivate && !isActive
          return (
            <li className={`${styles.row}${isSelected ? ` ${styles.selected}` : ''}`} key={revision.id}>
              <div>
                <div className={styles.titleLine}>
                  <strong>Revision {revision.revisionNumber}: {revision.title}</strong>
                  {isActive ? <Label variant="accent">Active</Label> : null}
                  <ValidationLabel state={revision.validation} />
                </div>
                <div className={styles.metadata}>
                  <span>{revision.generator}</span>
                  <span className={styles.separator} aria-hidden="true">·</span>
                  <span>created by {revision.createdBy}</span>
                  <span className={styles.separator} aria-hidden="true">·</span>
                  <time dateTime={revision.createdAt}>{revision.createdElapsed}</time>
                </div>
                <div className={styles.counts}>
                  <span>{revision.unitCount} units</span>
                  <span className={styles.separator} aria-hidden="true">·</span>
                  <span>{revision.hierarchySummary}</span>
                  <span className={styles.separator} aria-hidden="true">·</span>
                  <span>{revision.reviewActivityCount} review activities</span>
                </div>
              </div>
              <div className={styles.actions}>
                <Button
                  size="small"
                  variant={isSelected ? 'invisible' : 'default'}
                  disabled={isSelected}
                  onClick={() => onPreview(revision.id)}
                >
                  {isSelected ? 'Previewing' : 'Preview'}
                </Button>
                {!isActive ? (
                  <Button
                    size="small"
                    variant="primary"
                    disabled={!canMakeActive}
                    title={!canActivate ? 'You do not have permission to activate this revision' : undefined}
                    onClick={() => onMakeActive(revision.id)}
                  >
                    Make Active
                  </Button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {selectedHasActivity && selectedRevisionId !== activeRevisionId ? (
        <p className={styles.notice}>
          This preview has review activity. Making it Active preserves every revision, but review state is not automatically transferred between materially different stack organizations.
        </p>
      ) : null}
    </section>
  )
}
