import type {ComponentProps, ReactNode} from 'react'
import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

vi.mock('@primer/react', () => {
  return {
    Button: (props: ComponentProps<'button'> & {leadingVisual?: unknown; trailingVisual?: unknown; block?: boolean}) => {
      const domProps = {...props}
      delete domProps.leadingVisual
      delete domProps.trailingVisual
      delete domProps.block
      return <button {...domProps}>{props.children}</button>
    },
    Heading: ({children, as: Component = 'h1', ...props}: {children: ReactNode; as?: 'h1' | 'h2' | 'h3' | 'h4'} & ComponentProps<'h1'>) => (
      <Component {...props}>{children}</Component>
    ),
    Text: ({children, ...props}: ComponentProps<'span'>) => <span {...props}>{children}</span>,
    Label: (props: ComponentProps<'span'> & {variant?: string}) => {
      const domProps = {...props}
      delete domProps.variant
      return <span data-label {...domProps}>{props.children}</span>
    },
    CounterLabel: ({children, ...props}: ComponentProps<'span'>) => (
      <span data-counter {...props}>{children}</span>
    ),
    ProgressBar: (props: ComponentProps<'div'>) => <div role="progressbar" {...props} />,
    TextInput: (props: ComponentProps<'input'> & {leadingVisual?: unknown; trailingVisual?: unknown}) => {
      const domProps = {...props}
      delete domProps.leadingVisual
      delete domProps.trailingVisual
      return <input {...domProps} />
    },
    Spinner: (props: ComponentProps<'div'>) => <div role="status" {...props}>Loading</div>,
  }
})

import {PullRequestsView} from '../pull-requests-view'

describe('PullRequestsView component', () => {
  it('renders pull requests table with Base/Head SHA identity and progress', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="checkout-platform" />,
    )

    // Header and title
    expect(html).toContain('Pull requests')
    expect(html).toContain('octo-labs')
    expect(html).toContain('checkout-platform')

    // Table role and accessibility
    expect(html).toContain('role="table"')
    expect(html).toContain('aria-label="Pull request table"')

    // PR #184 details
    expect(html).toContain('#184')
    expect(html).toContain('Extract payment authorization from checkout orchestration')
    expect(html).toContain('maya-chen')
    expect(html).toContain('c31d4a7') // Head short SHA
    expect(html).toContain('ad982e1') // Base short SHA
    expect(html).toContain('Provider boundary · revision 4')

    // Progress meters
    expect(html).toContain('Senior')
    expect(html).toContain('Agent')
    expect(html).toContain('1/4')
    expect(html).toContain('1/2')

    // Directions
    expect(html).toContain('2 directions')

    // No write operations
    expect(html).not.toContain('New pull request')
    expect(html).not.toContain('Merge pull request')
  })

  it('renders unmistakable stale state for PR #179', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="checkout-platform" />,
    )

    expect(html).toContain('#179')
    expect(html).toContain('Refactor legacy cart session storage')
    expect(html).toContain('Stale')
    expect(html).toContain('PR head commit moved to f491c01')
  })

  it('renders assigned to user badge', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="checkout-platform" />,
    )

    expect(html).toContain('Assigned to you')
  })

  it('renders empty repository view when there are no pull requests', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="payment-service" pullRequests={[]} />,
    )

    expect(html).toContain('No pull requests found')
    expect(html).toContain('octo-labs/payment-service')
  })

  it('renders lost access lockdown view when access is denied', () => {
    const html = renderToString(
      <PullRequestsView
        owner="octo-labs"
        repo="checkout-platform"
        initialState="access-denied"
      />,
    )

    expect(html).toContain('Repository access revoked')
    expect(html).toContain('Access denied')
    expect(html).toContain('Zero-knowledge lockdown')
    // Crucial: No PR titles or summaries should be rendered
    expect(html).not.toContain('Extract payment authorization')
    expect(html).not.toContain('#184')
  })
})
