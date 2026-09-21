import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {PullRequestOverview} from '../pull-request-overview'
import {pr184Overview, pr42Overview, staleRoundOverviewFixture} from '@/fixtures/github/fixtures'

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
    expect(html).not.toContain('round-c31d4a7')
    expect(html).not.toContain('stack-r4')
  })

  it('renders target mirror PR #42 overview for onnxruntime-qnn with HTP rounds', () => {
    const html = renderToString(
      <PullRequestOverview
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        number="42"
        data={pr42Overview}
      />,
    )

    // PR title and context
    expect(html).toContain('Add QNN HTP FP16 precision quantization and context binary caching')
    expect(html).toContain('#42')
    expect(html).toContain('feature/htp-fp16-caching')
    expect(html).toContain('d79f2c1') // Head SHA
    expect(html).toContain('8a11b02') // Base SHA

    // Rounds
    expect(html).toContain('Round 3')
    expect(html).toContain('Serialize QNN context binary to disk cache with CRC32 integrity validation')
    expect(html).toContain('Round 2')
    expect(html).toContain('Implement HTP backend FP16 quantization node visitor')
    expect(html).toContain('Round 1')

    // Attention items
    expect(html).toContain('Senior verification required for QNN context cache disk serialization')
    expect(html).toContain('Review context cache serialization')
  })
})
