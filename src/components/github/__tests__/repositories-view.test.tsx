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

import {RepositoriesView} from '../repositories-view'

describe('RepositoriesView component', () => {
  it('renders connected repositories list with accessible landmarks and details', () => {
    const html = renderToString(<RepositoriesView initialState="connected" />)

    // Heading and landmarks
    expect(html).toContain('Connected repositories')
    expect(html).toContain('GitHub integration · Read-only')
    expect(html).toContain('role="feed"')
    expect(html).toContain('aria-label="Repository list"')
    expect(html).toContain('aria-label="5 repositories"')
    expect(html).toContain('aria-label="Repository search"')
    expect(html).not.toContain('Account:')

    // Repositories listed
    expect(html).toContain('checkout-platform')
    expect(html).toContain('runtime')
    expect(html).toContain('payment-service')
    expect(html).toContain('legacy-billing')

    // Read-only indicator and no mutation buttons
    expect(html).toContain('Read-only')
    expect(html).not.toContain('Create repository')
    expect(html).not.toContain('New repository')
    expect(html).not.toContain('Push commit')
  })

  it('renders disconnected state when initialState is disconnected', () => {
    const html = renderToString(<RepositoriesView initialState="disconnected" />)

    expect(html).toContain('Connect GitHub')
    expect(html).toContain('Strictly read-only integration')
    expect(html).toContain('Review Stack never requests write permission')
    expect(html).not.toContain('checkout-platform')
  })

  it('renders installation-required state', () => {
    const html = renderToString(<RepositoriesView initialState="installation-required" />)

    expect(html).toContain('Install Review Stack on')
    expect(html).toContain('Installation required')
    expect(html).toContain('Enforced security boundary')
  })

  it('renders lost access state when access is denied', () => {
    const html = renderToString(<RepositoriesView initialState="access-denied" />)

    expect(html).toContain('Repository access revoked')
    expect(html).toContain('Access denied')
    expect(html).toContain('Zero-knowledge lockdown')
    expect(html).toContain('Cached source, commit summaries, and discussions purged')
  })

  it('renders rate-limited degraded mode screen', () => {
    const html = renderToString(<RepositoriesView initialState="rate-limited" />)

    expect(html).toContain('GitHub API rate limited')
    expect(html).toContain('Degraded mode')
    expect(html).toContain('Local fixture fallback')
  })

  it('renders empty repositories state when repository list is empty', () => {
    const html = renderToString(
      <RepositoriesView initialState="connected" repositories={[]} />,
    )

    expect(html).toContain('No repositories found')
  })
})
