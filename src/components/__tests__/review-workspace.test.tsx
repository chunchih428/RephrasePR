import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {ReviewWorkspace} from '../review-workspace'
import {fixtureWorkspace} from '@/fixtures/workspace'
import type {PullRequestWorkspace} from '@/domain/review-stack'

describe('ReviewWorkspace Component (Slice 4)', () => {
  it('renders with bespoke UI elements, stack progress, and commit list', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)

    // PR Context bar
    expect(html).toContain('Extract payment authorization from checkout orchestration')
    expect(html).toContain('#184')
    expect(html).toContain('maya-chen')
    expect(html).toContain('feature/payment-provider-boundary')
    expect(html).toContain('c31d4a7')

    // Navigation bar
    expect(html).toContain('Review Stack')
    expect(html).toContain('Original Diff')

    // Stack summary bar
    expect(html).toContain('Provider boundary · revision 4')
    expect(html).toContain('Tree verified')
    expect(html).toContain('Senior')
    expect(html).toContain('Agent')

    // Commit list in stack panel
    expect(html).toContain('Define the payment provider boundary')
    expect(html).toContain('Add async authorization lifecycle')
    expect(html).toContain('Migrate the representative card flow')

    // Context panel for initial commit
    expect(html).toContain('Reframed Commit 1')
    expect(html).toContain('Purpose')
    expect(html).toContain('Why it is ordered here')
    expect(html).toContain('Classification')
    expect(html).toContain('Review questions')

    // Action buttons
    expect(html).toContain('Senior Approved')
    expect(html).toContain('Override Classification…')
  })

  it('renders queue mode segmented buttons for Senior review routing', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)

    expect(html).toContain('My queue')
    expect(html).toContain('Senior')
    expect(html).toContain('All')
    expect(html).toContain('review units')
  })

  it('renders action options for senior review and escalation', () => {
    // Test with a workspace where the active commit needs senior review
    const workspaceWithUnapproved: PullRequestWorkspace = {
      ...fixtureWorkspace,
      activeStack: {
        ...fixtureWorkspace.activeStack,
        commits: [
          {
            ...fixtureWorkspace.activeStack.commits[1]!, // 'Add async authorization lifecycle'
            status: 'needs-senior-review',
          },
        ],
      },
    }

    const html = renderToString(<ReviewWorkspace workspace={workspaceWithUnapproved} />)

    expect(html).toContain('Needs senior review')
    expect(html).toContain('Senior Approve')
    expect(html).toContain('Escalate Warning')
    expect(html).toContain('Override Classification…')
  })

  it('renders agent check action for low-level mechanical commits', () => {
    const lowLevelCommit = {
      ...fixtureWorkspace.activeStack.commits[0]!,
      id: 'commit-low',
      level: 'low' as const,
      status: 'needs-agent-check' as const,
      risk: 'low' as const,
      title: 'Mechanical update',
    }

    const workspaceWithLow: PullRequestWorkspace = {
      ...fixtureWorkspace,
      activeStack: {
        ...fixtureWorkspace.activeStack,
        commits: [lowLevelCommit],
      },
    }

    const html = renderToString(<ReviewWorkspace workspace={workspaceWithLow} />)

    expect(html).toContain('Request Agent Check')
    expect(html).toContain('Escalate to Senior')
  })

  it('satisfies Spec AC-10: displays "Senior scope complete" banner when all senior commits are approved, NEVER claiming full PR approval', () => {
    // All senior-level commits approved
    const allSeniorApprovedWorkspace: PullRequestWorkspace = {
      ...fixtureWorkspace,
      activeStack: {
        ...fixtureWorkspace.activeStack,
        commits: fixtureWorkspace.activeStack.commits.map((c) =>
          c.level !== 'low' ? {...c, status: 'senior-approved'} : c,
        ),
      },
    }

    const html = renderToString(<ReviewWorkspace workspace={allSeniorApprovedWorkspace} />)

    // Milestone banner exists
    expect(html).toContain('senior-scope-banner')
    expect(html).toContain('Senior scope complete')
    expect(html).toContain('All senior-review commits in this stack have been approved')

    // AC-10 Security Invariant: Must explicitly affirm PR remains separate from full approval
    expect(html).toContain(
      'Full PR approval remains separate from senior scope completion',
    )
    // Never claims entire PR approved
    expect(html).not.toContain('PR Approved')
    expect(html).not.toContain('Pull request approved')
  })

  it('renders GitHub-style [ ] Viewed checkbox for individual reviewer reading progress', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)

    // Viewed checkbox rendered on commit rows
    expect(html).toContain('Viewed')
    expect(html).toContain('Mark commit 1 as viewed')
    expect(html).toContain('commit-viewed-toggle')

    // Viewed progress meter rendered in summary bar
    expect(html).toContain('Viewed')
    expect(html).toContain('0/6')

    // Keyboard shortcut hint includes v
    expect(html).toContain('<kbd>v</kbd>')
    expect(html).toContain('viewed')
  })
})
