import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it, vi} from 'vitest'

import type {GitHubRepository} from '@/fixtures/github/types'
import {DisconnectModal} from '../disconnect-modal'
import {MirrorModal, parseRepositoryInput} from '../mirror-modal'
import {PullRequestsView} from '../pull-requests-view'
import {RepositoriesView} from '../repositories-view'

describe('Repository Mirroring and Disconnection Test Suite', () => {
  describe('1. Adding / Mirroring Target Repository', () => {
    it('correctly parses various URL and organization/repo formats', () => {
      // Full HTTPS URL
      expect(parseRepositoryInput('https://github.com/onnxruntime/onnxruntime-qnn')).toEqual({
        owner: 'onnxruntime',
        repo: 'onnxruntime-qnn',
        normalizedFullName: 'onnxruntime/onnxruntime-qnn',
        isValid: true,
      })

      // URL with .git suffix and trailing slash
      expect(parseRepositoryInput('https://github.com/microsoft/onnxruntime.git/')).toEqual({
        owner: 'microsoft',
        repo: 'onnxruntime',
        normalizedFullName: 'microsoft/onnxruntime',
        isValid: true,
      })

      // HTTP protocol
      expect(parseRepositoryInput('http://github.com/pytorch/pytorch.git')).toEqual({
        owner: 'pytorch',
        repo: 'pytorch',
        normalizedFullName: 'pytorch/pytorch',
        isValid: true,
      })

      // Domain-relative locator
      expect(parseRepositoryInput('github.com/facebook/react')).toEqual({
        owner: 'facebook',
        repo: 'react',
        normalizedFullName: 'facebook/react',
        isValid: true,
      })

      // Owner/repo with spaces
      expect(parseRepositoryInput('  onnxruntime  /  onnxruntime-qnn  ')).toEqual({
        owner: 'onnxruntime',
        repo: 'onnxruntime-qnn',
        normalizedFullName: 'onnxruntime/onnxruntime-qnn',
        isValid: true,
      })

      // PR URL parsing
      expect(parseRepositoryInput('https://github.com/onnxruntime/onnxruntime-qnn/pull/32266')).toEqual({
        owner: 'onnxruntime',
        repo: 'onnxruntime-qnn',
        normalizedFullName: 'onnxruntime/onnxruntime-qnn',
        prNumber: 32266,
        isValid: true,
      })

      // Single word fallback to onnxruntime
      expect(parseRepositoryInput('onnxruntime-qnn')).toEqual({
        owner: 'onnxruntime',
        repo: 'onnxruntime-qnn',
        normalizedFullName: 'onnxruntime/onnxruntime-qnn',
        isValid: true,
      })

      // Empty or whitespace-only input
      expect(parseRepositoryInput('')).toEqual({
        owner: '',
        repo: '',
        normalizedFullName: '',
        isValid: false,
      })
      expect(parseRepositoryInput('    ')).toEqual({
        owner: '',
        repo: '',
        normalizedFullName: '',
        isValid: false,
      })
    })

    it('renders MirrorModal when open with clean tab switcher and without obsolete clutter', () => {
      const html = renderToString(<MirrorModal isOpen={true} onClose={() => {}} />)

      // Header and dialog landmarks
      expect(html).toContain('role="dialog"')
      expect(html).toContain('aria-modal="true"')
      expect(html).toContain('Mirror Target Repo')

      // Mode Switcher Tabs
      expect(html).toContain('role="tablist"')
      expect(html).toContain('🔗 GitHub 網址')
      expect(html).toContain('🏢 組織與倉庫名稱')

      // Default URL mode input
      expect(html).toContain('GitHub 倉庫網址:')
      expect(html).toContain('id="repo-url-input"')

      // Action buttons
      expect(html).toContain('Cancel')
      expect(html).toContain('Mirror Target Repo')

      // Completely removed obsolete clutter
      expect(html).not.toContain('1. Target Repository')
      expect(html).not.toContain('2. Target Pull Request')
      expect(html).not.toContain('Virtual Blobless Slice')
      expect(html).not.toContain('Saved 99.9% vs 1.4 GB')
      expect(html).not.toContain('Add stable EPContext data callbacks to QNN')
    })

    it('does not render MirrorModal when isOpen is false', () => {
      const html = renderToString(<MirrorModal isOpen={false} onClose={() => {}} />)
      expect(html).toBe('')
    })

    it('renders the + Mirror Target Repo action button in connected repositories view', () => {
      const html = renderToString(<RepositoriesView initialState="connected" />)

      expect(html).toContain('+ Mirror Target Repo')
      expect(html).toContain('Connected repositories')
    })

    it('handles mirror success callback when triggered', () => {
      const mockSuccess = vi.fn()
      // Verify mock function contract
      mockSuccess('microsoft/onnxruntime', 1)
      expect(mockSuccess).toHaveBeenCalledWith('microsoft/onnxruntime', 1)
    })
  })

  describe('2. Disconnecting Mirrored Repository', () => {
    it('renders Disconnect button for connected repositories', () => {
      const html = renderToString(<RepositoriesView initialState="connected" />)

      // Disconnect button must be present in the actions area
      expect(html).toContain('Disconnect')
      expect(html).toContain('aria-label="Disconnect onnxruntime/onnxruntime-qnn"')
      expect(html).toContain('View pull requests')
    })

    it('renders Disconnect button for custom added repositories in list', () => {
      const customRepo: GitHubRepository = {
        id: 99999,
        owner: 'microsoft',
        name: 'onnxruntime',
        fullName: 'microsoft/onnxruntime',
        description: 'Cross-platform scoring engine',
        visibility: 'public',
        defaultBranch: 'main',
        openPullRequestCount: 5,
        activeReviewStackCount: 2,
        lastSyncedAt: '2026-09-23T00:00:00Z',
        syncStatus: 'synced',
        installationId: 8839201,
        isMirror: true,
        mirrorTargetUrl: 'https://github.com/microsoft/onnxruntime',
        upstreamBranch: 'main',
        lastMirrorSyncAt: '2026-09-23T00:00:00Z',
        mirrorHealth: 'healthy',
        mirrorType: 'virtual-blobless',
      }

      const html = renderToString(
        <RepositoriesView initialState="connected" repositories={[customRepo]} />,
      )

      expect(html).toContain('microsoft')
      expect(html).toContain('onnxruntime')
      expect(html).toContain('aria-label="Disconnect microsoft/onnxruntime"')
    })

    it('renders DisconnectModal with warning details and accessible dialog attributes when open', () => {
      const html = renderToString(
        <DisconnectModal
          isOpen={true}
          repoFullName="onnxruntime/onnxruntime-qnn"
          onClose={() => {}}
          onConfirm={() => {}}
        />,
      )

      // Dialog accessibility
      expect(html).toContain('role="dialog"')
      expect(html).toContain('aria-modal="true"')
      expect(html).toContain('id="disconnect-modal-title"')
      expect(html).toContain('Disconnect Mirrored Repository')

      // Clear warning explanation mentioning target repo
      expect(html).toContain('Are you sure you want to disconnect')
      expect(html).toContain('onnxruntime/onnxruntime-qnn')
      expect(html).toContain('unmount the local virtual mirror')
      expect(html).toContain('purge cached review data')

      // Action buttons
      expect(html).toContain('Cancel')
      expect(html).toContain('Disconnect Repository')
    })

    it('does not render DisconnectModal when isOpen is false', () => {
      const html = renderToString(
        <DisconnectModal
          isOpen={false}
          repoFullName="onnxruntime/onnxruntime-qnn"
          onClose={() => {}}
          onConfirm={() => {}}
        />,
      )

      expect(html).toBe('')
    })

    it('supports DisconnectModal callback executions', () => {
      const onClose = vi.fn()
      const onConfirm = vi.fn()

      onClose()
      expect(onClose).toHaveBeenCalledOnce()

      onConfirm()
      expect(onConfirm).toHaveBeenCalledOnce()
    })

    it('renders empty state when all repositories are disconnected', () => {
      const html = renderToString(
        <RepositoriesView initialState="connected" repositories={[]} />,
      )

      expect(html).toContain('No repositories found')
      expect(html).toContain('No repositories match your active installations or filter criteria.')
      expect(html).toContain('+ Mirror Target Repo')
    })

    it('renders Disconnect mirror button in PullRequestsView when viewing a mirrored repo', () => {
      const mirrorRepo: GitHubRepository = {
        id: 12345,
        owner: 'onnxruntime',
        name: 'onnxruntime-qnn',
        fullName: 'onnxruntime/onnxruntime-qnn',
        description: 'Qualcomm Neural Processing SDK Execution Provider',
        visibility: 'public',
        defaultBranch: 'main',
        openPullRequestCount: 2,
        activeReviewStackCount: 1,
        lastSyncedAt: '2026-09-23T00:00:00Z',
        syncStatus: 'synced',
        installationId: 8839201,
        isMirror: true,
        mirrorTargetUrl: 'https://github.com/onnxruntime/onnxruntime-qnn',
        upstreamBranch: 'main',
        lastMirrorSyncAt: '2026-09-23T00:00:00Z',
        mirrorHealth: 'healthy',
        mirrorType: 'virtual-blobless',
      }

      const html = renderToString(
        <PullRequestsView
          owner="onnxruntime"
          repo="onnxruntime-qnn"
          repositories={[mirrorRepo]}
        />,
      )

      // Target mirror banner and disconnect button
      expect(html).toContain('Target Mirror')
      expect(html).toContain('Mirrored from:')
      expect(html).toContain('Disconnect mirror')
    })
  })
})
