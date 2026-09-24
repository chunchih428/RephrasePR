import type {ComponentProps, ReactNode} from 'react'
import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

const routePath = '/onnxruntime/onnxruntime-qnn/pulls/29/rounds/e931a04/original'

vi.mock('next/navigation', () => ({
  usePathname: () => routePath,
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))

vi.mock('@primer/react', () => ({
  Button: ({children, ...props}: ComponentProps<'button'> & {leadingVisual?: unknown; trailingVisual?: unknown}) => {
    const domProps = {...props}
    delete domProps.leadingVisual
    delete domProps.trailingVisual
    return <button {...domProps}>{children}</button>
  },
  CounterLabel: ({children}: {children?: ReactNode}) => <span>{children}</span>,
  Heading: ({children, as: Component = 'h2'}: {children?: ReactNode; as?: 'h1' | 'h2' | 'h3'}) => (
    <Component>{children}</Component>
  ),
  IconButton: ({'aria-label': label}: {'aria-label': string}) => <button aria-label={label} />,
  Label: ({children}: {children?: ReactNode}) => <span>{children}</span>,
  ProgressBar: ({progress}: {progress: number}) => <div aria-valuenow={progress} />,
  Textarea: (props: ComponentProps<'textarea'> & {block?: boolean; resize?: string}) => {
    const domProps = {...props}
    delete domProps.block
    delete domProps.resize
    return <textarea {...domProps} />
  },
}))

import ReviewVersionLayout from '../layout'
import StackPage from '../stack/[stackId]/page'
import OriginalDiffPage from './page'

const params = Promise.resolve({
  owner: 'onnxruntime',
  repo: 'onnxruntime-qnn',
  number: '29',
  headSha: 'e931a04',
})

describe('PR Diff route identity', () => {
  it('shares the PR #29 header and selected SHA navigation', async () => {
    const element = await ReviewVersionLayout({children: <div>diff body</div>, params})
    const html = renderToString(element)

    expect(html).toContain('Upgrade Qualcomm AI Engine Direct SDK to v2.24')
    expect(html).toContain('#29')
    expect(html).toContain('e931a04')
    expect(html).toContain('Review Stack')
    expect(html).toContain('Directions')
    expect(html).not.toContain('PR Diff')
    expect(html).not.toContain('Add QNN HTP FP16 precision quantization')
  })

  it('serves PR #29 source changes instead of the PR #42 fixture', async () => {
    const element = await OriginalDiffPage({params, searchParams: Promise.resolve({})})
    const html = renderToString(element)

    expect(html).toContain('QNN_SDK_VERSION')
    expect(html).toContain('&quot;2.24&quot;')
    expect(html).not.toContain('HtpPrecisionMode')
    expect(html).not.toContain('Back to Review Stack')
  })

  it('binds Review Stack fixtures to the exact PR and Head SHA', async () => {
    const valid = await StackPage({
      params: Promise.resolve({...await params, headSha: 'c4190fa', stackId: 'stack-sdk-r1'}),
    })
    const html = renderToString(valid)
    expect(html).toContain('Update QNN C API bindings for SDK 2.24')
    expect(html).not.toContain('Configure HTP backend runtime options')

    const selectedCommit = await StackPage({
      params: Promise.resolve({...await params, headSha: 'c4190fa', stackId: 'stack-sdk-r1'}),
      searchParams: Promise.resolve({commit: 'commit-sdk-provider-compatibility'}),
    })
    const selectedHtml = renderToString(selectedCommit)
    expect(selectedHtml).toContain('Reject incompatible SDK runtimes before initializing')
    expect(selectedHtml).toContain('qnn_provider_factory.cc')
    expect(selectedHtml).toContain('aria-current="page"')

    await expect(StackPage({
      params: Promise.resolve({...await params, headSha: 'c4190fa', stackId: 'stack-qnn-r4'}),
    })).rejects.toThrow('NOT_FOUND')
  })
})
