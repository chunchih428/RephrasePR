import type {ComponentProps} from 'react'
import React from 'react'
import styles from './progress-bar.module.css'

export interface ProgressBarProps extends ComponentProps<'div'> {
  progress?: number
  variant?: 'default' | 'accent' | 'success' | 'attention' | 'danger'
}

export function ProgressBar({
  progress = 0,
  variant = 'default',
  className = '',
  ...props
}: ProgressBarProps) {
  const clampedProgress = Math.min(100, Math.max(0, progress))
  const variantClass = styles[variant] || styles.default

  return (
    <div
      role="progressbar"
      aria-valuenow={clampedProgress}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`${styles.progressTrack} ${className}`.trim()}
      {...props}
    >
      <div
        className={`${styles.progressFill} ${variantClass}`}
        style={{width: `${clampedProgress}%`}}
      />
    </div>
  )
}
