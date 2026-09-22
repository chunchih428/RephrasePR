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

    // Repositories listed cleanly
    expect(html).toContain('checkout-platform')
    expect(html).toContain('runtime')
    expect(html).toContain('payment-service')
    expect(html).toContain('legacy-billing')
    expect(html).toContain('onnxruntime-qnn')
    expect(html).toContain('Qualcomm Neural Processing SDK (QNN) Execution Provider')

    // Clean repository cards without bulky mirror badges or banners
    expect(html).not.toContain('Target Mirror')
    expect(html).not.toContain('⚡ Blobless 240 KB')
    expect(html).not.toContain('📌 Referenced Target PR')

    // Local fixture preview and streamlined interface (no fake cache controls or account row)
    expect(html).toContain('Preview local repository fixture')
    expect(html).not.toContain('Review Stack Cache:')
    expect(html).not.toContain('Prune Unreferenced Cache')
    expect(html).not.toContain('Account:')
    expect(html).toContain('aria-label="6 repositories"')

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

  it('renders a truthful local fixture preview and PR reference selection', () => {
    const html = renderToString(<MirrorModal isOpen={true} onClose={() => {}} />)

    expect(html).toContain('Local repository fixture preview')
    expect(html).toContain('1. Target Repository Preset')
    expect(html).toContain('onnxruntime / onnxruntime-qnn')
    expect(html).toContain('2. Select Target PR to Reference (一鍵選擇對照 PR)')
    expect(html).toContain('Add QNN HTP FP16 precision quantization and context binary caching')
    expect(html).toContain('Fix shared memory leak in QNN EP session initialization')
    expect(html).toContain('Local fixture only')
    expect(html).toContain('No storage operation')
    expect(html).toContain('Preview fixture PR #42')
    expect(html).not.toContain('Saved 99.9%')
  })
})
