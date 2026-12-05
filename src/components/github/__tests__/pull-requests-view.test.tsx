import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {defaultPullRequests} from '@/fixtures/github/fixtures'
import {PullRequestsView} from '../pull-requests-view'

describe('PullRequestsView component', () => {
  it('renders neat pull requests list with title, owner, branches, rounds, and directions without clutter', () => {
    const html = renderToString(
      <PullRequestsView owner="octo-labs" repo="checkout-platform" />,
    )

    // Page title; repository directory context belongs to the shared app header.
    expect(html).toContain('Pull requests')
    expect(html).not.toContain('Repository breadcrumb')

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
    expect(html).toContain('Check for new pull requests')
    expect(html).toContain('Add PR')
    expect(html).not.toContain('state=connected')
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

  it('renders real open QNN pull requests without duplicating global directory context', () => {
    const html = renderToString(
      <PullRequestsView owner="onnxruntime" repo="onnxruntime-qnn" />,
    )

    expect(html).not.toContain('Target Mirror')
    expect(html).not.toContain('Repository breadcrumb')

    // Genuine open QNN PR #42
    expect(html).toContain('#42')
    expect(html).toContain('Add QNN HTP FP16 precision quantization and context binary caching')
    expect(html).toContain('qnn-npu-lead')

    // Genuine open QNN PR #38
    expect(html).toContain('#38')
    expect(html).toContain('Fix shared memory leak in QNN EP session initialization')
    expect(html).toContain('tensor-dev')

    // Genuine open QNN PR #29
    expect(html).toContain('#29')
    expect(html).toContain('Upgrade Qualcomm AI Engine Direct SDK to v2.24')
    expect(html).toContain('sdk-builder')

    // Fake PRs must not exist
    expect(html).not.toContain('#32266')
    expect(html).not.toContain('#31638')

    // Add PR button exists
    expect(html).toContain('Add PR')

    // One-click clear controls remain on their corresponding rows.
    expect(html).toContain('Clear PR')

    // No assigned to you card/badge
    expect(html).not.toContain('Assigned to you')
  })

  it('uses the matching leading icon and accessible label for each target PR state', () => {
    const source = defaultPullRequests['onnxruntime/onnxruntime-qnn'][0]!
    const html = renderToString(
      <PullRequestsView
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        pullRequests={[
          {...source, number: 860, state: 'merged'},
          {...source, number: 608, state: 'closed'},
          {...source, number: 745, state: 'open'},
        ]}
      />,
    )

    expect(html).toContain('aria-label="Merged pull request #860"')
    expect(html).toContain('data-pr-state-icon="merged"')
    expect(html).toContain('aria-label="Closed pull request #608"')
    expect(html).toContain('data-pr-state-icon="closed"')
    expect(html).toContain('aria-label="Open pull request #745"')
    expect(html).toContain('data-pr-state-icon="open"')
  })
})
