import type {ComponentProps, ReactNode} from 'react'
import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

vi.mock('next/navigation', () => ({useRouter: () => ({refresh: vi.fn()})}))

vi.mock('@primer/react', () => ({
  Button: (props: ComponentProps<'button'> & {leadingVisual?: unknown; trailingVisual?: unknown}) => {
    const domProps = {...props}
    delete domProps.leadingVisual
    delete domProps.trailingVisual
    delete (domProps as Record<string, unknown>).variant
    delete (domProps as Record<string, unknown>).size
    return <button {...domProps}>{props.children}</button>
  },
  Heading: ({children, as: Component = 'h1', ...props}: {children: ReactNode; as?: 'h1' | 'h2' | 'h3'} & ComponentProps<'h1'>) => (
    <Component {...props}>{children}</Component>
  ),
  Label: (props: ComponentProps<'span'> & {variant?: string}) => {
    const domProps = {...props}
    delete domProps.variant
    return <span {...domProps}>{props.children}</span>
  },
  Text: ({children, ...props}: ComponentProps<'span'>) => <span {...props}>{children}</span>,
}))

import {AgentTaskView, hostedRevisionDestination} from './agent-task-view'
import {getFixtureAgentTask} from './fixtures'

describe('AgentTaskView', () => {
  it('refuses to build a copyable command from an unsafe route identifier', () => {
    expect(() => getFixtureAgentTask('task; curl attacker.invalid')).toThrow('Invalid fixture task ID.')
  })

  it('shows event milestones and a copyable CLI command without fake percentage progress', () => {
    const html = renderToString(<AgentTaskView task={getFixtureAgentTask('task_fixture_waiting')} />)

    expect(html).toContain('Task timeline')
    expect(html).toContain('Task issued')
    expect(html).toContain('Waiting for your agent')
    expect(html).toContain('14 minutes ago')
    expect(html).toContain('npm run reviewstack -- task pull task_fixture_waiting')
    expect(html).toContain('Copy command')
    expect(html).toContain('ad982e1f6f7e30ab925f42907c8c74fde79845bf')
    expect(html).toContain('c31d4a73c4aa4bfa0d8ee90d9cbdfc906cfc3221')
    expect(html).not.toContain('progressbar')
    expect(html).not.toContain('%')
  })

  it('renders diagnostics as escaped text and keeps an invalid result non-reviewable', () => {
    const task = getFixtureAgentTask('task_fixture_invalid')
    task.diagnostic = {
      code: 'FINAL_TREE_MISMATCH',
      message: '<img src=x onerror=alert(1)>',
      details: [{label: 'Next step', value: '<script>unsafe()</script>'}],
    }

    const html = renderToString(<AgentTaskView task={task} />)

    expect(html).toContain('FINAL_TREE_MISMATCH')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).toContain('&lt;script&gt;unsafe()&lt;/script&gt;')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('Preview revision')
  })

  it('auto-opens only a completed hosted generation revision', () => {
    const completedHosted = getFixtureAgentTask('task_fixture_waiting')
    completedHosted.state = 'succeeded'
    completedHosted.hostedExecution = {
      provider: 'gemini',
      model: 'gemini-3.5',
      stage: 'submitted',
    }
    completedHosted.revisionUrl = '/owner/repository/pulls/1/rounds/abcdef0/stack/revision-1'

    expect(hostedRevisionDestination(completedHosted)).toBe(completedHosted.revisionUrl)
    expect(hostedRevisionDestination({...completedHosted, hostedExecution: undefined})).toBeNull()
    expect(hostedRevisionDestination({...completedHosted, state: 'processing'})).toBeNull()
    expect(hostedRevisionDestination({...completedHosted, revisionUrl: undefined})).toBeNull()
  })
})
