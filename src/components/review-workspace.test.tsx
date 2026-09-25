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
import {ReviewWorkspace} from './review-workspace'

function withCommits(
  commits: PullRequestWorkspace['activeStack']['commits'],
): PullRequestWorkspace {
  return {
    ...fixtureWorkspace,
    activeStack: {...fixtureWorkspace.activeStack, commits},
  }
}

describe('ReviewWorkspace', () => {
  it('uses a compact Rephrased Commit selector above the full-width review', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain('Rephrased Commits')
    expect(html).toContain('Define the payment provider boundary')
    expect(html).toContain('Regenerate payment API client')
    expect(html).toContain('Agent review')
    expect(html).toContain('Senior review')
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
    expect(html).toContain('classification is uncertain and requires Senior review')
  })

  it('renders one focused commit review with file, line, and commit comment affordances', () => {
    const selectedCommit = fixtureWorkspace.activeStack.commits.find((commit) => commit.id === 'commit-boundary')!
    const changedFilesLabel = `${selectedCommit.files.length} changed files`
    const html = renderToString(
      <ReviewWorkspace workspace={fixtureWorkspace} initialCommitId="commit-boundary" />,
    ).replaceAll('<!-- -->', '')

    expect(html).toContain('Rephrased Commit 1')
    expect(html).toContain('id="rephrased-commit"')
    expect(html).toContain('aria-label="Agent review: Not required"')
    expect(html).toContain('aria-label="Senior review: Approved"')
    expect(html).toContain('Approval')
    expect(html).toContain('Approved')
    expect(html).toContain('High risk')
    expect(html).toContain('aria-label="76 changed lines"')
    expect(html).toContain('+72')
    expect(html).toContain('−4')
    expect(html).toContain('src/payments/provider.ts')
    expect(html).toContain('aria-label="Add comment on line R1"')
    expect(html.indexOf('role="cell">1</span>')).toBeLessThan(html.indexOf('aria-label="Add comment on line R1"'))
    expect(html).not.toContain('Comment on this file')
    expect(html).not.toContain('Add file comment')
    expect(html).toContain('Submit review for this Rephrased Commit')
    expect(html).toContain('Approve commit')
    expect(html).toContain('Viewed')
    expect(html).toContain('authenticated submission is not wired')
    expect(html.lastIndexOf('Approved')).toBeLessThan(html.lastIndexOf(changedFilesLabel))
    expect(html.lastIndexOf(changedFilesLabel)).toBeLessThan(html.indexOf('Review context and focused questions'))
  })

  it('anchors every commit navigation target to the selected Rephrased Commit heading', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)

    for (const commit of fixtureWorkspace.activeStack.commits) {
      expect(html).toContain(`?commit=${commit.id}#rephrased-commit`)
    }
  })

  it('does not present Senior approval as completion for a low-level Agent-routed unit', () => {
    const html = renderToString(
      <ReviewWorkspace workspace={fixtureWorkspace} initialCommitId="commit-generated-client" />,
    )

    expect(html).toContain('Low-level commits are completed by Agent review, not Senior approval.')
    expect(html).toContain('disabled=""')
    expect(html).toContain('Agent review')
    expect(html).toContain('Senior review')
  })

  it('reports Senior completion separately from overall readiness', () => {
    const commits = fixtureWorkspace.activeStack.commits.map((commit) =>
      commit.level === 'low' ? commit : {...commit, status: 'senior-approved' as const},
    )
    const html = renderToString(<ReviewWorkspace workspace={withCommits(commits)} />)

    expect(html).toContain('Senior scope complete')
    expect(html).toContain('1 agent checks and 1 human escalations remain.')
    expect(html).not.toContain('PR approved')
  })

  it('derives stack totals and generation date from workspace data', () => {
    const files = fixtureWorkspace.activeStack.commits.flatMap((commit) => commit.files)
    const uniqueFiles = new Set(files.map((file) => file.path)).size
    const additions = files.reduce((total, file) => total + file.additions, 0)
    const deletions = files.reduce((total, file) => total + file.deletions, 0)
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain(`${fixtureWorkspace.activeStack.commits.length} Rephrased Commits`)
    expect(html).toContain(`${uniqueFiles} changed files`)
    expect(html).toContain(`+${additions}`)
    expect(html).toContain(`−${deletions}`)
    expect(html).toContain(fixtureWorkspace.activeStack.createdAt.slice(0, 10))
  })
})
