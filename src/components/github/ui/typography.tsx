import type {ElementType, ReactNode} from 'react'
import React from 'react'

export interface HeadingProps {
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
  id?: string
  className?: string
  children?: ReactNode
  [key: string]: unknown
}

export function Heading({
  as = 'h1',
  className = '',
  children,
  ...props
}: HeadingProps) {
  const Component = as as ElementType
  return (
    <Component className={className} {...props}>
      {children}
    </Component>
  )
}

export interface TextProps {
  as?: 'span' | 'p' | 'div' | 'small'
  id?: string
  className?: string
  children?: ReactNode
  [key: string]: unknown
}

export function Text({
  as = 'span',
  className = '',
  children,
  ...props
}: TextProps) {
  const Component = as as ElementType
  return (
    <Component className={className} {...props}>
      {children}
    </Component>
  )
}
