import {describe, expect, it} from 'vitest'

import {
  defaultInstallation,
  defaultRepositories,
  getPullRequestOverviewData,
  lostAccessOverviewFixture,
  pr184AttentionItems,
  pr184Rounds,
  staleRoundOverviewFixture,
} from '../fixtures'

describe('GitHub typed fixtures', () => {
  it('defines read-only permissions for the default installation', () => {
    expect(defaultInstallation.permissions).toEqual({
      metadata: 'read',
      contents: 'read',
      pullRequests: 'read',
    })
    expect(defaultInstallation.accountName).toBe('octo-labs')
  })

  it('contains expected default repositories with read-only sync states', () => {
    expect(defaultRepositories.length).toBeGreaterThanOrEqual(4)
    const checkoutRepo = defaultRepositories.find((r) => r.name === 'checkout-platform')
    expect(checkoutRepo).toBeDefined()
    expect(checkoutRepo?.visibility).toBe('private')
    expect(checkoutRepo?.syncStatus).toBe('synced')
    expect(checkoutRepo?.defaultBranch).toBe('main')
  })

  it('guarantees Base/Head SHA identity for all review rounds', () => {
    expect(pr184Rounds.length).toBe(3)

    // Round 3 (Current)
    expect(pr184Rounds[0].roundNumber).toBe(3)
    expect(pr184Rounds[0].headSha).toBe('c31d4a7')
    expect(pr184Rounds[0].baseSha).toBe('ad982e1')
    expect(pr184Rounds[0].state).toBe('current')

    // Round 2 (Historical)
    expect(pr184Rounds[1].roundNumber).toBe(2)
    expect(pr184Rounds[1].headSha).toBe('b27c910')
    expect(pr184Rounds[1].baseSha).toBe('ad982e1')
    expect(pr184Rounds[1].state).toBe('historical')

    // Round 1 (Historical)
    expect(pr184Rounds[2].roundNumber).toBe(1)
    expect(pr184Rounds[2].headSha).toBe('a91f202')
    expect(pr184Rounds[2].baseSha).toBe('ad982e1')
    expect(pr184Rounds[2].state).toBe('historical')

    // Verify all rounds have unique Head SHAs and preserve Base SHA
    const headShas = pr184Rounds.map((r) => r.headSha)
    expect(new Set(headShas).size).toBe(3)
    for (const round of pr184Rounds) {
      expect(round.baseSha).toBe('ad982e1')
    }
  })

  it('contains unmistakable stale round fixture when head SHA has moved', () => {
    expect(staleRoundOverviewFixture.pullRequest.freshness).toBe('stale')
    expect(staleRoundOverviewFixture.rounds[0].state).toBe('stale')
    expect(staleRoundOverviewFixture.rounds[0].staleReason).toContain('PR commit detected')
  })

  it('strictly scrubs cached source, summaries, and discussions in lostAccessOverviewFixture', () => {
    expect(lostAccessOverviewFixture.accessState).toBe('lost')
    expect(lostAccessOverviewFixture.rounds).toHaveLength(0)
    expect(lostAccessOverviewFixture.attentionItems).toHaveLength(0)
    expect(lostAccessOverviewFixture.lostAccessNotice).toBeDefined()
    expect(lostAccessOverviewFixture.lostAccessNotice?.reason).toContain('access was revoked')
  })

  it('contains valid attention items mapped to target SHAs', () => {
    expect(pr184AttentionItems.length).toBe(2)
    const seniorItem = pr184AttentionItems.find((i) => i.kind === 'senior-pending')
    expect(seniorItem).toBeDefined()
    expect(seniorItem?.targetSha).toBe('c31d4a7')

    const escalatedItem = pr184AttentionItems.find((i) => i.kind === 'escalated')
    expect(escalatedItem).toBeDefined()
    expect(escalatedItem?.targetSha).toBe('c31d4a7')
  })

  it('configures onnxruntime-qnn as an explicit local fixture', () => {
    const qnnRepo = defaultRepositories.find((r) => r.fullName === 'onnxruntime/onnxruntime-qnn')
    expect(qnnRepo).toBeDefined()
    expect(qnnRepo?.dataSource).toBe('local-fixture')
    expect(qnnRepo?.fixtureSourceUrl).toBe('https://github.com/onnxruntime/onnxruntime-qnn')
    expect(qnnRepo?.syncStatus).toBe('synced')
    expect(qnnRepo?.openPullRequestCount).toBe(3)
  })

  it('resolves PR overview data dynamically across repositories', () => {
    // onnxruntime-qnn PR 42 (QNN HTP FP16)
    const qnnPr42 = getPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', 42)
    expect(qnnPr42).toBeDefined()
    expect(qnnPr42?.pullRequest.title).toContain('HTP FP16')
    expect(qnnPr42?.rounds.length).toBe(3)
    expect(qnnPr42?.rounds[0].headSha).toBe('d79f2c1')
    expect(qnnPr42?.rounds[0].baseSha).toBe('8a11b02')
    expect(qnnPr42?.attentionItems.length).toBe(2)

    // onnxruntime-qnn PR 29 (current round has no Active Stack; prior stack is historical)
    const qnnPr29 = getPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', 29)
    expect(qnnPr29).toBeDefined()
    expect(qnnPr29?.pullRequest.freshness).toBe('current')
    expect(qnnPr29?.pullRequest.activeRoundId).toBe('round-e931a04')
    expect(qnnPr29?.pullRequest.activeStackStatus).toBe('none')
    expect(qnnPr29?.rounds[0].state).toBe('current')
    expect(qnnPr29?.rounds[0].activeStackId).toBeUndefined()
    expect(qnnPr29?.rounds[1].state).toBe('historical')
    expect(qnnPr29?.rounds[1].activeStackId).toBe('stack-sdk-r1')

    // checkout-platform PR 184
    const coPr184 = getPullRequestOverviewData('octo-labs', 'checkout-platform', 184)
    expect(coPr184).toBeDefined()
    expect(coPr184?.pullRequest.number).toBe(184)

    // Unknown PR
    const notFound = getPullRequestOverviewData('onnxruntime', 'onnxruntime-qnn', 9999)
    expect(notFound).toBeNull()
  })
})
