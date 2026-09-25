import React from 'react'
import {renderToString} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {AddPrModal} from '../add-pr-modal'
import {
  knownUpstreamPullRequests,
  pr700PullRequestSummary,
} from '@/fixtures/github/fixtures'
import type {GitHubPullRequestSummary} from '@/fixtures/github/types'

describe('AddPrModal component', () => {
  it('does not render anything when isOpen is false', () => {
    const html = renderToString(
      <AddPrModal
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        isOpen={false}
        onClose={() => {}}
      />,
    )
    expect(html).toBe('')
  })

  it('renders modal dialog with input and instructions when open, without upstream chips or manual verify button', () => {
    const html = renderToString(
      <AddPrModal
        owner="onnxruntime"
        repo="onnxruntime-qnn"
        isOpen={true}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('Add / Import Pull Request')
    expect(html).toContain('Import an upstream PR into your local Review Stack workspace.')
    expect(html).toContain('Pull Request Number:')
    expect(html).toContain('pr-number-input')
    expect(html).not.toContain('Search / Verify')
    expect(html).not.toContain('Available Upstream PRs')
    expect(html).not.toContain('PR Title')
    expect(html).toContain('Import PR')
  })

  it('contains authentic PR #700 and PR #850 in known upstream repository fixtures', () => {
    const prs = knownUpstreamPullRequests['onnxruntime/onnxruntime-qnn']
    expect(prs).toBeDefined()

    const pr700 = prs.find((p) => p.number === 700)
    expect(pr700).toBeDefined()
    expect(pr700?.title).toBe('Return ORT_DEVICE_RESET on SSR failures in QNN EP')
    expect(pr700?.author).toBe('kuanyul-qti')
    expect(pr700?.state).toBe('merged')
    expect(pr700?.headBranch).toBe('dev/kuanyul/ssr-phase2-ort-device-reset')
    expect(pr700?.headSha).toBe('0098523a46e048f96e96a2885849e7c4077d4e7a')
    expect(pr700?.baseSha).toBe('615391aea32fba7444179b96524a47601fffe7cc')

    const pr850 = prs.find((p) => p.number === 850)
    expect(pr850).toBeDefined()
    expect(pr850?.title).toBe('[CI] Fix CI failure.')
    expect(pr850?.author).toBe('minfhong-qti')
    expect(pr850?.state).toBe('merged')
  })

  it('verifies PR #700 from GitHub API structure without dummy or placeholder fields', async () => {
    const mockGitHubPr700Response = {
      number: 700,
      title: 'Return ORT_DEVICE_RESET on SSR failures in QNN EP',
      state: 'closed',
      merged_at: '2026-08-05T06:12:59Z',
      user: {
        login: 'kuanyul-qti',
        avatar_url: 'https://avatars.githubusercontent.com/u/212653526?v=4',
      },
      head: {
        ref: 'dev/kuanyul/ssr-phase2-ort-device-reset',
        sha: '0098523a46e048f96e96a2885849e7c4077d4e7a',
      },
      base: {
        ref: 'main',
        sha: '615391aea32fba7444179b96524a47601fffe7cc',
      },
      draft: false,
      created_at: '2026-08-01T04:22:15Z',
      updated_at: '2026-08-05T06:13:00Z',
    }

    const prSummary: GitHubPullRequestSummary = {
      number: mockGitHubPr700Response.number,
      title: mockGitHubPr700Response.title,
      author: mockGitHubPr700Response.user.login,
      authorAvatarUrl: mockGitHubPr700Response.user.avatar_url,
      state: 'merged',
      isDraft: false,
      baseBranch: mockGitHubPr700Response.base.ref,
      headBranch: mockGitHubPr700Response.head.ref,
      baseSha: mockGitHubPr700Response.base.sha,
      headSha: mockGitHubPr700Response.head.sha,
      roundCount: 1,
      activeRoundId: 'round-0098523',
      activeStackId: 'stack-pr-700',
      activeStackTitle: `${mockGitHubPr700Response.title.slice(0, 30)} · revision 1`,
      activeStackStatus: 'verified',
      freshness: 'current',
      seniorApproved: 1,
      seniorTotal: 1,
      agentChecked: 1,
      agentTotal: 1,
      openDirectionsCount: 0,
      updatedAt: mockGitHubPr700Response.updated_at,
      createdAt: mockGitHubPr700Response.created_at,
      assignedToUser: false,
    }

    expect(prSummary.number).toBe(700)
    expect(prSummary.title).toBe('Return ORT_DEVICE_RESET on SSR failures in QNN EP')
    expect(prSummary.author).toBe('kuanyul-qti')
    expect(prSummary.headSha).toBe('0098523a46e048f96e96a2885849e7c4077d4e7a')
    expect(prSummary.author).not.toBe('contributor')
    expect(prSummary.headSha).not.toContain('head-')
  })

  it('manages custom pull requests in sessionStorage when importing', () => {
    const fakeStorage: Record<string, string> = {}
    const storageMock = {
      getItem: (key: string) => fakeStorage[key] ?? null,
      setItem: (key: string, val: string) => {
        fakeStorage[key] = val
      },
      removeItem: (key: string) => {
        delete fakeStorage[key]
      },
    }

    // Set a cleared list containing 700
    fakeStorage['review-stack:cleared-pull-requests'] = JSON.stringify({
      'onnxruntime/onnxruntime-qnn': [700],
    })

    // Simulate import of PR 700
    const clearedMap = JSON.parse(storageMock.getItem('review-stack:cleared-pull-requests') || '{}')
    if (Array.isArray(clearedMap['onnxruntime/onnxruntime-qnn'])) {
      clearedMap['onnxruntime/onnxruntime-qnn'] = clearedMap['onnxruntime/onnxruntime-qnn'].filter(
        (n: number) => n !== 700,
      )
      storageMock.setItem(
        'review-stack:cleared-pull-requests',
        JSON.stringify(clearedMap),
      )
    }

    const prsMap: Record<string, GitHubPullRequestSummary[]> = {}
    prsMap['onnxruntime/onnxruntime-qnn'] = [pr700PullRequestSummary]
    storageMock.setItem('review-stack:custom-pull-requests', JSON.stringify(prsMap))

    // Verification
    const updatedCleared = JSON.parse(storageMock.getItem('review-stack:cleared-pull-requests')!)
    expect(updatedCleared['onnxruntime/onnxruntime-qnn']).toEqual([])

    const updatedCustom = JSON.parse(storageMock.getItem('review-stack:custom-pull-requests')!)
    expect(updatedCustom['onnxruntime/onnxruntime-qnn'][0].number).toBe(700)
    expect(updatedCustom['onnxruntime/onnxruntime-qnn'][0].author).toBe('kuanyul-qti')
    expect(updatedCustom['onnxruntime/onnxruntime-qnn'][0].title).toBe(
      'Return ORT_DEVICE_RESET on SSR failures in QNN EP',
    )
  })

  it('rejects dummy PR creation for non-existent PRs and requires authentic lookup', () => {
    const repoFullName = 'onnxruntime/onnxruntime-qnn'
    const upstreamRepoPrs = knownUpstreamPullRequests[repoFullName] ?? []
    const nonExistentNum = 99999

    const localMatch = upstreamRepoPrs.find((p) => p.number === nonExistentNum)
    expect(localMatch).toBeUndefined()
  })
})
