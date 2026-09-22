import type {ComponentProps, ComponentType} from 'react'
import React from 'react'
import styles from './input.module.css'

export interface TextInputProps extends ComponentProps<'input'> {
  leadingVisual?: ComponentType<{size?: number | string; className?: string}>
  trailingVisual?: ComponentType<{size?: number | string; className?: string}>
}

export function TextInput({
  leadingVisual: LeadingVisual,
  trailingVisual: TrailingVisual,
  className = '',
  ...props
}: TextInputProps) {
  const leadingClass = LeadingVisual ? styles.inputWithLeadingVisual : ''
  const trailingClass = TrailingVisual ? styles.inputWithTrailingVisual : ''

  return (
    <div className={styles.inputWrapper}>
      {LeadingVisual ? (
        <span className={styles.leadingVisual}>
          <LeadingVisual size={16} />
        </span>
      ) : null}
      <input
        className={`${styles.input} ${leadingClass} ${trailingClass} ${className}`.trim()}
        {...props}
      />
      {TrailingVisual ? (
        <span className={styles.trailingVisual}>
          <TrailingVisual size={16} />
        </span>
      ) : null}
    </div>
  )
}
