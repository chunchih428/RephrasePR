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
import {pr184Overview, pr700Overview, staleRoundOverviewFixture} from '@/fixtures/github/fixtures'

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

    // Slice 3 agent-neutral revision selection
    expect(html).toContain('Stack revisions')
    expect(html).toContain('Fixture producer A')
    expect(html).toContain('Fixture producer B')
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

  it('renders interactive Round and Head SHA tab switcher with progress inside PR', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    // Switcher header and tablist
    expect(html).toContain('Round &amp; Head SHA Switcher')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('aria-label="Review round head sha tabs"')

    // Tab buttons for each round
    expect(html).toContain('Round 3')
    expect(html).toContain('c31d4a7')
    expect(html).toContain('Round 2')
    expect(html).toContain('b27c910')
    expect(html).toContain('Round 1')
    expect(html).toContain('a91f202')

    // Selected round progress and actions inside PR
    expect(html).toContain('Senior Review')
    expect(html).toContain('Agent Checks')
    expect(html).toContain('Review Stack')
    expect(html).toContain('Original Diff')
  })

  it('renders tabbed Original SHA view with collapsible Review Directions and Rephrased Commits', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    // Tree hierarchy
    expect(html).toContain('Review Directions')
    expect(html).toContain('Review provider token storage encryption and audit log masking')
    expect(html).toContain('security-lead')
    expect(html).toContain('Rephrased Commits (Review Stack)')
    expect(html).toContain('Extract payment authorization boundary')
    expect(html).toContain('[1/3]')
    expect(html).toContain('+142')
    expect(html).toContain('-85')
    expect(html).toContain('Isolate direct third-party gateway interactions behind generic provider facade.')
  })

  it('renders GitHub-style fixed-height dropdown selector and revision stepper', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="octo-labs"
        repo="checkout-platform"
        number="184"
        data={pr184Overview}
      />,
    )

    // Stepper navigation buttons
    expect(html).toContain('Prev')
    expect(html).toContain('Next')

    // Dropdown trigger showing round progress
    expect(html).toContain('Round 3 of 3:')
    expect(html).toContain('dropdownTriggerBtn')

    // Dropdown menu panel and scroll list
    expect(html).toContain('Review Rounds (3)')
    expect(html).toContain('dropdownScrollList')
    expect(html).toContain('固定高度捲動選單')

    // Stepper commit timeline
    expect(html).toContain('timelineStepper')
    expect(html).toContain('timelineStepRow')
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

  it('renders authentic onnxruntime-qnn PR #700 overview with real author and branch', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        number="700"
        data={pr700Overview}
      />,
    )

    expect(html).toContain('Return ORT_DEVICE_RESET on SSR failures in QNN EP')
    expect(html).toContain('kuanyul-qti')
    expect(html).toContain('dev/kuanyul/ssr-phase2-ort-device-reset')
    expect(html).toContain('0098523')
    expect(html).toContain('Merged')
  })
})
