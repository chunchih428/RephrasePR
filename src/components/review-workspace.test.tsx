import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

vi.mock('@primer/react', async () => {
  const {createElement} = await import('react')
  return {
    Button: ({children, disabled}: {children?: React.ReactNode; disabled?: boolean}) =>
      createElement('button', {disabled}, children),
    CounterLabel: ({children}: {children?: React.ReactNode}) =>
      createElement('span', null, children),
    Heading: ({as = 'h2', children}: {as?: string; children?: React.ReactNode}) =>
      createElement(as, null, children),
    IconButton: ({'aria-label': label}: {'aria-label': string}) =>
      createElement('button', {'aria-label': label}),
    Label: ({children}: {children?: React.ReactNode}) => createElement('span', null, children),
    ProgressBar: ({progress}: {progress: number}) =>
      createElement('div', {'aria-valuenow': progress}),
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

describe('ReviewWorkspace review routing', () => {
  it('defaults to Senior mode and includes high-risk and escalated low-level units', () => {
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain('aria-pressed="true">Senior')
    expect(html).toContain('Define the payment provider boundary')
    expect(html).toContain('Migrate remaining checkout call sites')
    expect(html).not.toContain('Regenerate payment API client')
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

  it('routes a low-level pending unit to an Agent Check rather than Senior approval', () => {
    const low = fixtureWorkspace.activeStack.commits.find(
      (commit) => commit.id === 'commit-generated-client',
    )!
    const html = renderToString(
      <ReviewWorkspace
        workspace={withCommits([{...low, risk: 'high', status: 'needs-agent-check'}])}
      />,
    )

    expect(html).toContain('Run agent check')
    expect(html).not.toContain('Senior approve')
    expect(html).toContain('Local fixture preview: authenticated browser actions are not wired yet.')
    expect(html).toContain('disabled=""')
  })

  it('derives stack totals and generation date from workspace data', () => {
    const files = fixtureWorkspace.activeStack.commits.flatMap((commit) => commit.files)
    const uniqueFiles = new Set(files.map((file) => file.path)).size
    const additions = files.reduce((total, file) => total + file.additions, 0)
    const deletions = files.reduce((total, file) => total + file.deletions, 0)
    const html = renderToString(<ReviewWorkspace workspace={fixtureWorkspace} />)
      .replaceAll('<!-- -->', '')

    expect(html).toContain(`${fixtureWorkspace.activeStack.commits.length} review units`)
    expect(html).toContain(`${uniqueFiles} changed files`)
    expect(html).toContain(`+${additions}`)
    expect(html).toContain(`−${deletions}`)
    expect(html).toContain(fixtureWorkspace.activeStack.createdAt.slice(0, 10))
    expect(html).not.toContain('Revision 4')
    expect(html).not.toContain('18 minutes ago')
  })
})
