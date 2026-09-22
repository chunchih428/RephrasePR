import type {ComponentProps} from 'react'
import React from 'react'
import styles from './spinner.module.css'

export interface SpinnerProps extends ComponentProps<'div'> {
  size?: 'small' | 'medium' | 'large'
}

export function Spinner({size = 'medium', className = '', ...props}: SpinnerProps) {
  const sizeClass = styles[size] || styles.medium
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${styles.spinner} ${sizeClass} ${className}`.trim()}
      {...props}
    />
  )
}
