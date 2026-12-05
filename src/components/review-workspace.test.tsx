import React, {type ComponentProps} from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

vi.mock('@primer/react', async () => {
  const {createElement} = await import('react')
  return {
    Button: ({children, disabled, type}: {children?: React.ReactNode; disabled?: boolean; type?: 'button' | 'submit'}) =>
      createElement('button', {disabled, type}, children),
    IconButton: ({'aria-label': label}: {'aria-label': string}) =>
      createElement('button', {'aria-label': label}),
    Label: ({children}: {children?: React.ReactNode}) => createElement('span', null, children),
    ProgressBar: ({progress}: {progress: number}) => createElement('div', {'aria-valuenow': progress}),
    Textarea: (props: ComponentProps<'textarea'> & {block?: boolean; resize?: string}) => {
      const domProps = {...props}
      delete domProps.block
      delete domProps.resize
      return createElement('textarea', domProps)
    },
    TextInput: (props: ComponentProps<'input'> & {block?: boolean; leadingVisual?: unknown}) => {
      const domProps = {...props}
      delete domProps.block
      delete domProps.leadingVisual
      return createElement('input', domProps)
    },
  }
})

import type {PullRequestWorkspace} from '@/domain/review-stack'
import {fixtureWorkspace} from '@/fixtures/workspace'
import {CommitReviewDialog, ReviewWorkspace} from './review-workspace'

function withCommits(
  commits: PullRequestWorkspace['activeStack']['commits'],
): PullRequestWorkspace {
  return {
    ...fixtureWorkspace,
    activeStack: {...fixtureWorkspace.activeStack, commits},
  }
}

describe('ReviewWorkspace', () => {
  it('checks independent AI evidence for medium-risk high-level commits without recording human approval', () => {
    const commit = {...fixtureWorkspace.activeStack.commits[0], risk: 'medium' as const,
      level: 'high' as const, status: 'needs-senior-review' as const,
      agentReview: {verdict: 'passed' as const, model: 'fixture-review-model',
        summary: 'No material concerns found in this patch.', reviewedAt: '2026-10-10T00:00:00.000Z'}}
    const html = renderToString(<ReviewWorkspace workspace={withCommits([commit])} />)
    expect(html).toContain('aria-label="Agent review: Checked"')
    expect(html).toContain('fixture-review-model: No material concerns found in this patch.')
    expect(html).toContain('aria-label="Approval: Pending"')
    expect(html).not.toContain('aria-label="Approval: Approved"')
  })

  it.each(['failed', 'unavailable'] as const)('does not check a %s AI review', (verdict) => {
    const commit = {...fixtureWorkspace.activeStack.commits[0], status: 'needs-senior-review' as const,
      agentReview: {verdict, model: 'fixture-review-model', summary: 'Manual review required.',
        reviewedAt: '2026-10-10T00:00:00.000Z'}}
    const html = renderToString(<ReviewWorkspace workspace={withCommits([commit])} />)
    expect(html).not.toContain('aria-label="Agent review: Checked"')
    expect(html).toContain('aria-label="Approval: Pending"')
  })
  it('collects pending inline comments in the review dialog and enables comment submission', () => {
    const commit = fixtureWorkspace.activeStack.commits[0]
    const html = renderToString(
      <CommitReviewDialog
        commit={commit}
        comment=""
        decision="comment"
        pendingComments={[{
          id: 'pending-1',
          state: 'pending',
          scope: 'line',
          body: 'Please verify this edge case.',
          filePath: commit.files[0].path,
          lineIndex: 0,
          lineKey: '0::1:addition',
          lineLabel: 'R1',
          side: 'right',
          oldLine: null,
          newLine: 1,
          lineKind: 'addition',
        }]}
        reviewState={{status: 'pending', version: 0}}
        submitReview={vi.fn()}
        onClose={vi.fn()}
        onCommentChange={vi.fn()}
        onDecisionChange={vi.fn()}
        onRemoveComment={vi.fn()}
        onSubmitted={vi.fn()}
      />,
    ).replaceAll('<!-- -->', '')

    expect(html).toContain('Comments included in this review')
    expect(html).toContain(commit.files[0].path)
    expect(html).toContain('Line R1')
    expect(html).toContain('Please verify this edge case.')
    expect(html).toContain('Submit comment')
    expect(html).not.toContain('Comment persistence is not connected yet')
  })

  it('allows an authorized approval for a low-level Rephrased Commit', () => {
    const commit = fixtureWorkspace.activeStack.commits.find((candidate) => candidate.level === 'low')!
    const html = renderToString(
      <CommitReviewDialog
        commit={commit}
        comment=""
        decision="approve"
        pendingComments={[]}
        reviewState={{status: 'pending', version: 0}}
        submitReview={vi.fn()}
        onClose={vi.fn()}
        onCommentChange={vi.fn()}
        onDecisionChange={vi.fn()}
        onRemoveComment={vi.fn()}
        onSubmitted={vi.fn()}
      />,
    ).replaceAll('<!-- -->', '')

    expect(html).toContain('Record an authorized approval for this exact Review Round and Stack.')
    expect(html).toContain('<button type="submit">Approve commit</button>')
    expect(html).not.toContain('Low-level commits are completed by Agent review')
  })

  it('uses a compact Rephrased Commit selector above the full-width review', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain('Rephrased Commits')
    expect(html).toContain('review-workspace-width')
    expect(html).toContain('Define the payment provider boundary')
    expect(html).toContain('Regenerate payment API client')
    expect(html).toContain('Agent review')
    expect(html).toContain('Approval')
    expect(html).not.toContain('Senior review')
    expect(html).toContain('?commit=commit-boundary')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('src/payments/provider.ts')
    expect(html).not.toContain('1 file · 10 lines')
    expect(html).not.toContain('All commits')
  })

  it('presents uncertain routing as Medium-level without hiding the uncertainty', () => {
    const html = renderToString(
      <ReviewWorkspace workspace={fixtureWorkspace} initialCommitId="commit-retry-config" />,
    )

    expect(html).toContain('Medium-level')
    expect(html).toContain('classification is uncertain and requires approval')
  })

  it('renders one focused commit review with file, line, and commit comment affordances', () => {
    const selectedCommit = fixtureWorkspace.activeStack.commits.find((commit) => commit.id === 'commit-boundary')!
    const changedFilesLabel = `${selectedCommit.files.length} changed files`
    const orderedPaths = selectedCommit.files.map((file) => file.path).reverse()
    const guidedCommit = {
      ...selectedCommit,
      readerGuide: {
        summary: 'This commit creates the boundary used by later payment changes.',
        whyItMatters: 'A clear boundary keeps provider details out of checkout code.',
        concepts: [{term: 'boundary', explanation: 'A defined place where two parts of a system interact.'}],
      },
      fileGuides: orderedPaths.map((path, index) => ({
        path,
        summary: `${path} defines the concrete behavior for this review unit and connects it to the payment boundary.`,
        implementationDetails: [{
          subject: index === 0 ? 'Payment provider contract' : 'Checkout integration',
          explanation: 'This unit establishes one responsibility and shows how the surrounding code calls it.',
        }],
        reviewFocus: ['Check that the responsibility is clear.'],
      })),
    }
    const html = renderToString(
      <ReviewWorkspace workspace={withCommits([guidedCommit])} initialCommitId="commit-boundary" />,
    ).replaceAll('<!-- -->', '')

    expect(html).toContain('Rephrased Commit 1')
    expect(html).toContain('id="rephrased-commit"')
    expect(html).toContain('aria-label="Agent review: Not required"')
    expect(html).toContain('aria-label="Approval: Approved"')
    expect(html).toContain('Approval')
    expect(html).toContain('Approved')
    expect(html).toContain('High risk')
    expect(html).toContain('aria-label="76 changed lines"')
    expect(html).toContain('+72')
    expect(html).toContain('−4')
    expect(html).not.toContain('+0')
    expect(html).not.toContain('−0')
    expect(html.indexOf(changedFilesLabel)).toBeLessThan(html.indexOf('+72'))
    expect(html.indexOf('+72')).toBeLessThan(html.indexOf('High risk'))
    expect(html).toContain('src/payments/provider.ts')
    expect(html).toContain('aria-label="Add comment on line R1"')
    expect(html.indexOf('role="cell">1</span>')).toBeLessThan(html.indexOf('aria-label="Add comment on line R1"'))
    expect(html).not.toContain('Comment on this file')
    expect(html).not.toContain('Add file comment')
    expect(html).toContain('Submit review')
    expect(html).toContain('aria-label="Diff settings"')
    expect(html).toContain('aria-label="Diff layout"')
    expect(html).toMatch(/aria-pressed="false"[^>]*><span[^>]*><\/span><span><b>Unified<\/b>/)
    expect(html).toMatch(/aria-pressed="true"[^>]*><span[^>]*>.*?<\/span><span><b>Split<\/b>/)
    expect(html.match(/>Unified<\/b>/g)).toHaveLength(1)
    expect(html.match(/>Split<\/b>/g)).toHaveLength(1)
    expect(html).not.toContain('Submit review for this Rephrased Commit')
    expect(html).toContain('aria-label="Comment on file src/payments/provider.ts"')
    expect(html).toContain('aria-label="Collapse file src/payments/provider.ts"')
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('Viewed')
    expect(html.indexOf(changedFilesLabel)).toBeLessThan(html.indexOf('aria-label="Recorded Rephrased Commit status"'))
    expect(html).toContain('Guide to this Rephrased Commit')
    expect(html).toContain('This commit creates the boundary used by later payment changes.')
    expect(html).toContain('Why it matters:')
    expect(html).toContain('aria-label="Guide for src/payments/provider.ts"')
    expect(html).toContain('Implementation guide')
    expect(html).toContain('Payment provider contract')
    expect(html).not.toContain('Core patch file')
    expect(html).not.toContain('Review context and focused questions')
    expect(html).not.toContain('suggested reading order')
    if (orderedPaths.length > 1) {
      expect(html.indexOf(orderedPaths[0])).toBeLessThan(html.indexOf(orderedPaths[1]))
    }
    expect(html).toMatch(/class="[^"]*syntax_keyword[^"]*">export<\/span>/)
    expect(html).toMatch(/class="[^"]*syntax_keyword[^"]*">interface<\/span>/)
  })

  it('keeps commit navigation shareable without forcing an anchor scroll', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)

    for (const commit of fixtureWorkspace.activeStack.commits) {
      expect(html).toContain(`?commit=${commit.id}`)
      expect(html).not.toContain(`?commit=${commit.id}#rephrased-commit`)
    }
  })

  it('hydrates personal Viewed progress for the selected Rephrased Commit', () => {
    const commit = fixtureWorkspace.activeStack.commits[0]
    const viewedPath = commit.files[0].path
    const html = renderToString(
      <ReviewWorkspace
        initialCommitId={commit.id}
        initialViewedFiles={{[commit.id]: [viewedPath]}}
        workspace={fixtureWorkspace}
      />,
    ).replaceAll('<!-- -->', '')

    expect(html).toContain(`1/${commit.files.length} viewed`)
    expect(html).toMatch(new RegExp(`checked=""[^>]*\/>Viewed`))
  })

  it('offers verified context expansion between non-contiguous diff hunks', () => {
    const baseCommit = fixtureWorkspace.activeStack.commits[0]
    const workspace = withCommits([{
      ...baseCommit,
      files: [{
        ...baseCommit.files[0],
        lines: [
          {oldLine: 29, newLine: 42, kind: 'context' as const, content: 'before omitted context'},
          {oldLine: 45, newLine: 58, kind: 'context' as const, content: 'after omitted context'},
        ],
      }],
    }])
    const html = renderToString(
      <ReviewWorkspace
        expandContext={vi.fn()}
        initialCommitId={baseCommit.id}
        workspace={workspace}
      />,
    )

    expect(html).toContain(`aria-label="Expand 20 lines upward in ${baseCommit.files[0].path}"`)
    expect(html).toContain(`aria-label="Expand upward to function start in ${baseCommit.files[0].path}"`)
    expect(html).toContain(`aria-label="Expand 20 lines downward in ${baseCommit.files[0].path}"`)
    expect(html).toContain(`aria-label="Expand downward to function end in ${baseCommit.files[0].path}"`)
    expect(html).toContain('15 unchanged lines hidden')
  })

  it('shows other Rephrased Commit regions from the same file as subdued review context', () => {
    const [selected, related] = fixtureWorkspace.activeStack.commits
    const sharedPath = selected.files[0].path
    const workspace = withCommits([
      selected,
      {
        ...related,
        id: 'commit-related-region',
        sequence: 2,
        title: 'Handle the second region in the provider file',
        files: [{
          path: sharedPath,
          additions: 1,
          deletions: 1,
          lines: [
            {oldLine: 80, newLine: null, kind: 'deletion', content: '  return legacy_provider;'},
            {oldLine: null, newLine: 80, kind: 'addition', content: '  return selected_provider;'},
          ],
        }],
      },
    ])
    const html = renderToString(
      <ReviewWorkspace workspace={workspace} initialCommitId={selected.id} />,
    )

    expect(html).toContain(`aria-label="Other Rephrased Commit changes in ${sharedPath}"`)
    expect(html).toContain('Shown for context; review decisions here apply only to the selected commit.')
    expect(html).toContain('Rephrased Commit 2')
    expect(html).toContain('Handle the second region in the provider file')
    expect(html).toContain('legacy_provider;')
    expect(html).toContain('selected_provider;')
  })

  it('keeps pending Approval separate from completion for a low-level Agent-routed unit', () => {
    const html = renderToString(
      <ReviewWorkspace workspace={fixtureWorkspace} initialCommitId="commit-generated-client" />,
    )

    expect(html).toContain('aria-label="Approval: Pending"')
    expect(html).toContain('disabled=""')
    expect(html).toContain('Agent review')
    expect(html).toContain('Approval')
    expect(html).not.toContain('Senior review')
  })

  it('records low-level Approval without completing its independent Agent review', () => {
    const commit = fixtureWorkspace.activeStack.commits.find((candidate) => candidate.level === 'low')!
    const html = renderToString(
      <ReviewWorkspace
        initialCommitId={commit.id}
        initialReviewStates={{[commit.id]: {status: 'approved', version: 1}}}
        workspace={fixtureWorkspace}
      />,
    )

    expect(html).toContain('aria-label="Approval: Approved"')
    expect(html).toContain('aria-label="Agent review: Pending"')
  })

  it('does not add a separate Senior-scope completion banner', () => {
    const commits = fixtureWorkspace.activeStack.commits.map((commit) =>
      commit.level === 'low' ? commit : {...commit, status: 'senior-approved' as const},
    )
    const html = renderToString(<ReviewWorkspace workspace={withCommits(commits)} />)

    expect(html).not.toContain('Senior scope complete')
    expect(html).not.toContain('agent checks and')
    expect(html).not.toContain('PR approved')
  })

  it('reduces the stack header to one data-derived Rephrased Commit review status', () => {
    const commits = fixtureWorkspace.activeStack.commits
    const reviewedCount = commits.filter(
      (commit) => commit.status === 'senior-approved' || commit.status === 'agent-checked',
    ).length
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain(`${commits.length} Rephrased Commits`)
    expect(html).toContain(`aria-label="${reviewedCount} of ${commits.length} Rephrased Commits reviewed"`)
    expect(html).not.toContain('Generated by')
    expect(html).not.toContain('Review Stack change totals')
    expect(html).not.toContain('Tree verified')
  })
})
