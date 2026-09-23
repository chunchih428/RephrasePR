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
    // Stale reason details are cleanly reserved for inside the PR Overview
    expect(html).not.toContain('PR head commit moved to f491c01')
  })

  it('does not render assigned to you badge because any reviewer can participate', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="checkout-platform" />,
    )

    expect(html).not.toContain('Assigned to you')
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

  it('renders target mirror banner and real open QNN pull requests for onnxruntime-qnn', () => {
    const html = renderToString(
      <PullRequestsView owner="onnxruntime" repo="onnxruntime-qnn" />,
    )

    // Target Mirror banner
    expect(html).toContain('Target Mirror')
    expect(html).toContain('https://github.com/onnxruntime/onnxruntime-qnn')
    expect(html).toContain('Up to date · Read-only')

    // Real open QNN PR #32266
    expect(html).toContain('#32266')
    expect(html).toContain('Add stable EPContext data callbacks to QNN')
    expect(html).toContain('GopalakrishnanN')

    // Real open QNN PR #31638
    expect(html).toContain('#31638')
    expect(html).toContain('[QNN EP] Accept htp_arch 79 (v79, Snapdragon 8 Elite)')
    expect(html).toContain('guptaishaan')

    // No assigned to you card/badge
    expect(html).not.toContain('Assigned to you')
  })

  it('renders add PR button for creating draft rephrased PR', () => {
    const html = renderToString(
      <PullRequestsView owner="onnxruntime" repo="onnxruntime-qnn" />,
    )

    expect(html).toContain('Add PR (Draft Rephrase)')
  })
})
