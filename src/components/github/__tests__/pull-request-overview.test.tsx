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

import {PullRequestOverview} from '../pull-request-overview'
import {
  getPullRequestOverviewData,
  pr184Overview,
  staleRoundOverviewFixture,
} from '@/fixtures/github/fixtures'

describe('PullRequestOverview component', () => {
  it('renders summary row and context bar with Base/Head SHA identity', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    // Context bar
    expect(html).toContain('Extract payment authorization from checkout orchestration')
    expect(html).toContain('#184')
    expect(html).toContain('maya-chen')
    expect(html).toContain('feature/payment-provider-boundary')

    // Base and Head SHA identity
    expect(html).toContain('Head')
    expect(html).toContain('c31d4a7')
    expect(html).toContain('Base')
    expect(html).toContain('ad982e1')

    // Summary row metrics
    expect(html).toContain('Review history summary')
    expect(html).toContain('3') // 3 review rounds
    expect(html).toContain('Local Codex · gpt-5.6')
    expect(html).toContain('Senior review')
    expect(html).toContain('Agent checks')

    // Navigation links
    expect(html).toContain('Overview')
    expect(html).toContain('Review Stack')
    expect(html).toContain('Original Diff')
    expect(html).toContain('Changes')
    expect(html).toContain('Directions')
    expect(html).toContain('Staged PRs')

    // Agent entry points stay read-only and separate from the SHA selector.
    expect(html).toContain('Generate stack with local agent')
    expect(html).toContain('href="/tasks/task_fixture_waiting"')
    expect(html).toContain('href="/agents"')
  })

  it('renders all review rounds simultaneously with visual distinction between current and historical', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    // All rounds present
    expect(html).toContain('Round 3')
    expect(html).toContain('Round 2')
    expect(html).toContain('Round 1')

    // Distinct freshness markers
    expect(html).toContain('Current')
    expect(html).toContain('Historical')

    // SHA identity on each round card
    expect(html).toContain('Head: <code>c31d4a7</code>')
    expect(html).toContain('Head: <code>b27c910</code>')
    expect(html).toContain('Head: <code>a91f202</code>')
    expect(html).toContain('Base: <code>ad982e1</code>')

    // Unit deltas
    expect(html).toContain('+1 added')
    expect(html).toContain('3 changed')

    // Visual distinction classes
    expect(html).toContain('currentRoundCard')
    expect(html).toContain('historicalRoundCard')
  })

  it('renders the selected Head SHA as the URL-backed PR version context', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
        selectedHeadSha="b27c910"
      />,
    )

    expect(html).toContain('aria-label="Selected review version"')
    expect(html).toContain('Review version')
    expect(html).toContain('c31d4a7')
    expect(html).toContain('b27c910')
    expect(html).toContain('a91f202')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('/overview?head=b27c910')

    // Every selected-version workspace route uses the selected SHA.
    expect(html).toContain('/rounds/b27c910/stack/stack-r2')
    expect(html).toContain('/rounds/b27c910/original?stack=stack-r2')
    expect(html).toContain('/rounds/b27c910/compare')
    expect(html).toContain('/rounds/b27c910/directions')
    expect(html).not.toContain('Round &amp; Head SHA Switcher')
    expect(html).not.toContain('role="tablist"')
  })

  it('keeps PR 29 stack state and progress isolated by selected Head SHA', () => {
    const data = getPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', 29)
    expect(data).not.toBeNull()

    const currentHtml = renderToString(
      <PullRequestOverview
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        number="29"
        data={data!}
        selectedHeadSha="e931a04"
      />,
    )
    expect(currentHtml).toContain('No Active Stack for e931a04')
    expect(currentHtml).toContain('0/2')
    expect(currentHtml).toContain('/rounds/e931a04/directions')
    expect(currentHtml).toContain('Previous Review Stack is stale')
    expect(currentHtml).not.toContain('/rounds/e931a04/stack/stack-sdk-r1')

    const historicalHtml = renderToString(
      <PullRequestOverview
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        number="29"
        data={data!}
        selectedHeadSha="c4190fa"
      />,
    )
    expect(historicalHtml).toContain('/rounds/c4190fa/stack/stack-sdk-r1')
    expect(historicalHtml).toContain('/rounds/c4190fa/original?stack=stack-sdk-r1')
    expect(historicalHtml).toContain('/rounds/c4190fa/directions')
    expect(historicalHtml).not.toContain('No Active Stack for c4190fa')
  })

  it('renders stale round notice when PR head has moved', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="179"
        data={staleRoundOverviewFixture}
      />,
    )

    expect(html).toContain('Stale')
    expect(html).toContain('staleRoundCard')
    expect(html).toContain('Review Stack stale')
    expect(html).toContain('f491c01')
  })

  it('renders attention items with action buttons', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    expect(html).toContain('Attention required')
    expect(html).toContain('High-level architectural unit requires Senior approval')
    expect(html).toContain('Low-level unit escalated by agent check')
    expect(html).toContain('Senior review commit 1')
  })

  it('STRICTLY scrubs all cached source, commit titles, commit summaries, and discussions in lost-access state', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        initialState="access-denied"
      />,
    )

    // Renders security denial gate
    expect(html).toContain('Repository access revoked')
    expect(html).toContain('Access denied')
    expect(html).toContain('Zero-knowledge lockdown')
    expect(html).toContain('Cached source, commit summaries, and discussions purged')

    // Acceptance check: NEVER expose cached source, summaries, or discussions in the lost-access state
    expect(html).not.toContain('Extract payment authorization from checkout orchestration')
    expect(html).not.toContain('Extract card payment intent flow into dedicated provider client')
    expect(html).not.toContain('Introduce provider token contract')
    expect(html).not.toContain('Initial payment authorization boundary')
    expect(html).not.toContain('Provider boundary · revision 4')
    expect(html).not.toContain('Commit 1 (Extract payment authorization boundary) alters checkout')
    expect(html).not.toContain('A call site differs from the representative flow')
    expect(html).not.toContain('round-c31d4a7')
    expect(html).not.toContain('stack-r4')
  })
})
