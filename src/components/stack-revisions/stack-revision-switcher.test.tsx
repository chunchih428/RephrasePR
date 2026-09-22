import type {ComponentProps, ReactNode} from 'react'
import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

vi.mock('@primer/react', () => ({
  Button: (props: ComponentProps<'button'> & {leadingVisual?: unknown; trailingVisual?: unknown}) => {
    const domProps = {...props}
    delete domProps.leadingVisual
    delete domProps.trailingVisual
    delete (domProps as Record<string, unknown>).variant
    delete (domProps as Record<string, unknown>).size
    return <button {...domProps}>{props.children}</button>
  },
  CounterLabel: ({children, ...props}: ComponentProps<'span'>) => <span {...props}>{children}</span>,
  Heading: ({children, as: Component = 'h1', ...props}: {children: ReactNode; as?: 'h1' | 'h2'} & ComponentProps<'h1'>) => (
    <Component {...props}>{children}</Component>
  ),
  Label: (props: ComponentProps<'span'> & {variant?: string}) => {
    const domProps = {...props}
    delete domProps.variant
    return <span {...domProps}>{props.children}</span>
  },
}))

import {StackRevisionSwitcher} from './stack-revision-switcher'
import type {StackRevisionSummary} from './types'

const revisions: StackRevisionSummary[] = [
  {
    id: 'stack-r1',
    revisionNumber: 1,
    title: 'Boundary-first organization',
    generator: 'Local Codex · 1.0',
    createdBy: 'jerry-dev',
    createdAt: '2026-09-21T08:10:00.000Z',
    createdElapsed: '46 minutes ago',
    validation: 'verified',
    unitCount: 6,
    hierarchySummary: '3 high · 2 low · 1 uncertain',
    reviewActivityCount: 4,
  },
  {
    id: 'stack-r2',
    revisionNumber: 2,
    title: 'Lifecycle-first organization',
    generator: 'Local Gemini · 1.0',
    createdBy: 'jerry-dev',
    createdAt: '2026-09-21T08:40:00.000Z',
    createdElapsed: '16 minutes ago',
    validation: 'verified',
    unitCount: 5,
    hierarchySummary: '3 high · 2 low',
    reviewActivityCount: 2,
  },
]

describe('StackRevisionSwitcher', () => {
  it('distinguishes the selected preview from the active immutable revision', () => {
    const html = renderToString(
      <StackRevisionSwitcher
        revisions={revisions}
        selectedRevisionId="stack-r2"
        activeRevisionId="stack-r1"
        canActivate
        onPreview={vi.fn()}
        onMakeActive={vi.fn()}
      />,
    )

    expect(html).toContain('Boundary-first organization')
    expect(html).toContain('Lifecycle-first organization')
    expect(html).toContain('Active')
    expect(html).toContain('Previewing')
    expect(html).toContain('Make Active')
    expect(html).toContain('review state is not automatically transferred')
    expect(html).toContain('Local Codex · 1.0')
    expect(html).toContain('6<!-- --> units')
  })

  it('disables activation without permission and escapes producer text', () => {
    const untrustedRevision = {
      ...revisions[1]!,
      id: 'stack-r3',
      revisionNumber: 3,
      title: '<script>not markup</script>',
    }
    const html = renderToString(
      <StackRevisionSwitcher
        revisions={[...revisions, untrustedRevision]}
        selectedRevisionId="stack-r3"
        activeRevisionId="stack-r1"
        canActivate={false}
        onPreview={vi.fn()}
        onMakeActive={vi.fn()}
      />,
    )

    expect(html).toContain('&lt;script&gt;not markup&lt;/script&gt;')
    expect(html).toContain('You do not have permission to activate this revision')
    expect(html).toMatch(/disabled=""[^>]*title="You do not have permission to activate this revision"/)
  })
})
