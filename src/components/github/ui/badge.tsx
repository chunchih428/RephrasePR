import type {ComponentProps, ReactNode} from 'react'
import React from 'react'
import styles from './badge.module.css'

export interface LabelProps extends ComponentProps<'span'> {
  variant?: 'default' | 'neutral' | 'success' | 'attention' | 'danger' | 'accent' | 'secondary'
  children?: ReactNode
}

export function Label({
  variant = 'default',
  className = '',
  children,
  ...props
}: LabelProps) {
  const normalizedVariant = variant === 'secondary' ? 'neutral' : variant
  const variantClass = styles[normalizedVariant] || styles.default
  return (
    <span data-label className={`${styles.badge} ${variantClass} ${className}`.trim()} {...props}>
      {children}
    </span>
  )
}

export interface CounterLabelProps extends ComponentProps<'span'> {
  children?: ReactNode
}

export function CounterLabel({className = '', children, ...props}: CounterLabelProps) {
  return (
    <span data-counter className={`${styles.counter} ${className}`.trim()} {...props}>
      {children}
    </span>
  )
}
