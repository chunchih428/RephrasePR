import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {PullRequestsView} from '../pull-requests-view'

describe('PullRequestsView component', () => {
  it('renders neat pull requests list with title, owner, branches, rounds, and directions without clutter', () => {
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
    expect(html).toContain('into')
    expect(html).toContain('from')
    expect(html).toContain('round')

    // Directions
    expect(html).toContain('2 directions')

    // Kept neat: Head SHA, Review Stack column, and Progress meters are moved inside PR
    expect(html).not.toContain('c31d4a7')
    expect(html).not.toContain('Review ->')
    expect(html).not.toContain('Provider boundary · revision 4')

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

  it('renders a truthful local fixture banner and QNN pull requests', () => {
    const html = renderToString(
      <PullRequestsView owner="onnxruntime" repo="onnxruntime-qnn" />,
    )

    // Local fixture banner
    expect(html).toContain('Local fixture')
    expect(html).toContain('https://github.com/onnxruntime/onnxruntime-qnn')
    expect(html).toContain('Offline · Read-only')
    expect(html).toContain('No repository was cloned, fetched, or synchronized')

    // PR #42 (QNN HTP FP16)
    expect(html).toContain('#42')
    expect(html).toContain('Add QNN HTP FP16 precision quantization and context binary caching')
    expect(html).toContain('qnn-npu-lead')
    expect(html).not.toContain('d79f2c1') // Head SHA moved inside PR
    expect(html).not.toContain('HTP FP16 &amp; binary cache · revision 4') // Stack moved inside PR

    // PR #29 truthfully reports that the current Head SHA has no Active Stack.
    expect(html).toContain('#29')
    expect(html).toContain('Upgrade Qualcomm AI Engine Direct SDK to v2.24')
    expect(html).toContain('Needs Review Stack')
  })
})
