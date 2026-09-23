import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {MirrorModal} from '../mirror-modal'
import {RepositoriesView} from '../repositories-view'

describe('RepositoriesView component', () => {
  it('renders connected repositories list with accessible landmarks and details', () => {
    const html = renderToString(<RepositoriesView initialState="connected" />)

    // Heading and landmarks
    expect(html).toContain('Connected repositories')
    expect(html).toContain('GitHub integration · Read-only')
    expect(html).toContain('role="feed"')
    expect(html).toContain('aria-label="Repository list"')

    // Repositories listed cleanly - only real target onnxruntime-qnn, fake repos removed
    expect(html).toContain('onnxruntime-qnn')
    expect(html).toContain('Qualcomm Neural Processing SDK (QNN) Execution Provider')
    expect(html).not.toContain('checkout-platform')
    expect(html).not.toContain('payment-service')
    expect(html).not.toContain('legacy-billing')

    // Clean repository cards without bulky mirror badges or banners
    expect(html).not.toContain('Target Mirror')
    expect(html).not.toContain('⚡ Blobless 240 KB')
    expect(html).not.toContain('📌 Referenced Target PR')

    // Mirror target repo action and streamlined interface
    expect(html).toContain('+ Mirror Target Repo')
    expect(html).not.toContain('Review Stack Cache:')
    expect(html).not.toContain('Prune Unreferenced Cache')
    expect(html).not.toContain('Account:')
    expect(html).toContain('aria-label="1 repositories"')

    // Read-only indicator and no mutation buttons
    expect(html).toContain('Read-only')
    expect(html).not.toContain('Create repository')
    expect(html).not.toContain('New repository')
    expect(html).not.toContain('Push commit')
  })

  it('renders disconnected state when initialState is disconnected', () => {
    const html = renderToString(<RepositoriesView initialState="disconnected" />)

    expect(html).toContain('Connect repository provider')
    expect(html).toContain('Strictly read-only integration')
    expect(html).toContain('Review Stack never requests write permission')
    expect(html).not.toContain('checkout-platform')
  })

  it('renders installation-required state', () => {
    const html = renderToString(<RepositoriesView initialState="installation-required" />)

    expect(html).toContain('Install Review Stack on')
    expect(html).toContain('Installation required')
    expect(html).toContain('Enforced security boundary')
  })

  it('renders lost access state when access is denied', () => {
    const html = renderToString(<RepositoriesView initialState="access-denied" />)

    expect(html).toContain('Repository access revoked')
    expect(html).toContain('Access denied')
    expect(html).toContain('Zero-knowledge lockdown')
    expect(html).toContain('Cached source, commit summaries, and discussions purged')
  })

  it('renders rate-limited degraded mode screen', () => {
    const html = renderToString(<RepositoriesView initialState="rate-limited" />)

    expect(html).toContain('GitHub API rate limited')
    expect(html).toContain('Degraded mode')
    expect(html).toContain('Local fixture fallback')
  })

  it('renders empty repositories state when repository list is empty', () => {
    const html = renderToString(
      <RepositoriesView initialState="connected" repositories={[]} />,
    )

    expect(html).toContain('No repositories found')
  })

  it('renders MirrorModal with blobless preset chips, custom input, and PR reference selection', () => {
    const html = renderToString(<MirrorModal isOpen={true} onClose={() => {}} />)

    expect(html).toContain('Mirror Target Repo')
    expect(html).toContain('1. Target Repository')
    expect(html).toContain('onnxruntime / onnxruntime-qnn')
    expect(html).toContain('2. Target Pull Request')
    expect(html).toContain('Add QNN HTP FP16 precision quantization and context binary caching')
    expect(html).toContain('Fix shared memory leak in QNN EP session initialization')
    expect(html).toContain('Virtual Blobless Slice')
    expect(html).toContain('Saved 99.9% vs 1.4 GB')
    expect(html).toContain('Mirror Target Repo')
  })
})
