import type {ComponentProps, ComponentType, ReactNode} from 'react'
import React from 'react'
import styles from './button.module.css'

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'default' | 'invisible' | 'ghost' | 'danger'
  size?: 'small' | 'medium' | 'large'
  leadingVisual?: ComponentType<{size?: number | string; className?: string}>
  trailingVisual?: ComponentType<{size?: number | string; className?: string}>
  block?: boolean
  children?: ReactNode
}

export function Button({
  variant = 'default',
  size = 'medium',
  leadingVisual: LeadingVisual,
  trailingVisual: TrailingVisual,
  block = false,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const variantClass = styles[variant] || styles.default
  const sizeClass = styles[size] || styles.medium
  const blockClass = block ? styles.block : ''

  return (
    <button
      type="button"
      className={`${styles.button} ${variantClass} ${sizeClass} ${blockClass} ${className}`.trim()}
      {...props}
    >
      {LeadingVisual ? (
        <span className={styles.visual}>
          <LeadingVisual size={size === 'small' ? 14 : 16} />
        </span>
      ) : null}
      {children}
      {TrailingVisual ? (
        <span className={styles.visual}>
          <TrailingVisual size={size === 'small' ? 14 : 16} />
        </span>
      ) : null}
    </button>
  )
}

export interface IconButtonProps extends ComponentProps<'button'> {
  icon: ComponentType<{size?: number | string; className?: string}>
  variant?: 'primary' | 'secondary' | 'default' | 'invisible' | 'ghost' | 'danger'
  size?: 'small' | 'medium' | 'large'
  'aria-label': string
}

export function IconButton({
  icon: Icon,
  variant = 'default',
  size = 'medium',
  className = '',
  ...props
}: IconButtonProps) {
  const variantClass = styles[variant] || styles.default
  const sizeClass = styles[size] || styles.medium

  return (
    <button
      type="button"
      className={`${styles.button} ${styles.iconButton} ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      <Icon size={size === 'small' ? 14 : 16} />
    </button>
  )
}
