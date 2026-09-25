import type {FixtureIdentityEntry, FixtureRepositoryGrant} from '@/server/auth/fixture-auth'
import type {GitHubPullRequestSnapshot} from '../types'
import type {FixturePullRequestSequence} from './fixture-github-reader'
import fixtureGitIdentity from '../../../../fixtures/repository.json'

export const FIXTURE_SESSION_TOKEN = 'fixture-session-reviewer'
export const FIXTURE_WEBHOOK_SECRET = 'fixture-webhook-secret-change-me'

export const fixtureRepository = Object.freeze({
  githubRepositoryId: '424242',
  installationId: '9001',
  owner: 'octo-org',
  name: 'payments-platform',
  visibility: 'private' as const,
})

export const fixtureReviewStackRepository = Object.freeze({
  githubRepositoryId: '424243',
  installationId: '9001',
  owner: 'octo-labs',
  name: 'checkout-platform',
  visibility: 'private' as const,
})

export const fixtureReviewStackRound = Object.freeze({
  id: `round-${fixtureGitIdentity.headSha.slice(0, 12)}`,
  repository: fixtureReviewStackRepository,
  pullRequestNumber: 184,
  baseSha: fixtureGitIdentity.baseSha,
  originalHeadSha: fixtureGitIdentity.headSha,
})

export const fixtureQnnRepository = Object.freeze({
  githubRepositoryId: '8839201',
  installationId: '8839201',
  owner: 'onnxruntime',
  name: 'onnxruntime-qnn',
  visibility: 'public' as const,
})

export const fixtureQnnRound = Object.freeze({
  id: 'round-d79f2c1',
  repository: fixtureQnnRepository,
  pullRequestNumber: 42,
  baseSha: '8a11b02000000000000000000000000000000000',
  originalHeadSha: 'd79f2c1000000000000000000000000000000000',
})

export const fixtureIdentityEntries: readonly FixtureIdentityEntry[] = [
  {
    token: FIXTURE_SESSION_TOKEN,
    identity: {provider: 'github', providerUserId: '1001', login: 'fixture-reviewer'},
  },
]

export const fixtureRepositoryGrants: readonly FixtureRepositoryGrant[] = [
  {providerUserId: '1001', repository: fixtureRepository},
  {providerUserId: '1001', repository: fixtureReviewStackRepository},
  {providerUserId: '1001', repository: fixtureQnnRepository},
]

export const fixturePullRequest: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '777001',
  number: 128,
  title: 'Separate payment authorization from capture',
  authorLogin: 'fixture-author',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '1111111111111111111111111111111111111111',
  },
  head: {
    ref: 'feature/payment-lifecycle',
    sha: '2222222222222222222222222222222222222222',
  },
  updatedAt: '2026-09-21T04:00:00.000Z',
})

export const fixtureQnnPullRequest42: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '994201',
  number: 42,
  title: 'Add QNN HTP FP16 precision quantization and context binary caching',
  authorLogin: 'qnn-npu-lead',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '8a11b02000000000000000000000000000000000',
  },
  head: {
    ref: 'feature/htp-fp16-caching',
    sha: 'd79f2c1000000000000000000000000000000000',
  },
  updatedAt: '2026-09-21T09:30:00.000Z',
})

export const fixtureQnnPullRequest38: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '993801',
  number: 38,
  title: 'Fix shared memory leak in QNN EP session initialization',
  authorLogin: 'tensor-dev',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '8a11b02000000000000000000000000000000000',
  },
  head: {
    ref: 'fix/ep-shm-leak',
    sha: 'b529e14000000000000000000000000000000000',
  },
  updatedAt: '2026-09-21T07:15:00.000Z',
})

export const fixtureQnnPullRequest29: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '992901',
  number: 29,
  title: 'Upgrade Qualcomm AI Engine Direct SDK to v2.24',
  authorLogin: 'sdk-builder',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '8a11b02000000000000000000000000000000000',
  },
  head: {
    ref: 'chore/qnn-sdk-2.24',
    sha: 'e931a04000000000000000000000000000000000',
  },
  updatedAt: '2026-09-21T06:00:00.000Z',
})

export const fixtureQnnPullRequest32266: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '9932266',
  number: 32266,
  title: 'Add stable EPContext data callbacks to QNN',
  authorLogin: 'GopalakrishnanN',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '8a11b02000000000000000000000000000000000',
  },
  head: {
    ref: 'qnn/epcontext-stable-callbacks',
    sha: 'ba58f8d1ef2cc85b5a7f1060afecb7ad98e968a8',
  },
  updatedAt: '2026-08-31T05:36:39Z',
})

export const fixtureQnnPullRequest31638: GitHubPullRequestSnapshot = Object.freeze({
  githubPullRequestId: '9931638',
  number: 31638,
  title: '[QNN EP] Accept htp_arch 79 (v79, Snapdragon 8 Elite)',
  authorLogin: 'guptaishaan',
  state: 'open' as const,
  draft: false,
  base: {
    ref: 'main',
    sha: '8a11b02000000000000000000000000000000000',
  },
  head: {
    ref: 'qnn/v79-snapdragon-8-elite',
    sha: '0b0acc4f9e31c21db9b57a1226f5fe7755334f5f',
  },
  updatedAt: '2026-08-11T18:15:27Z',
})

export const fixturePullRequestSequences: readonly FixturePullRequestSequence[] = [
  {repository: fixtureRepository, number: fixturePullRequest.number, snapshots: [fixturePullRequest]},
  {repository: fixtureQnnRepository, number: 32266, snapshots: [fixtureQnnPullRequest32266]},
  {repository: fixtureQnnRepository, number: 31638, snapshots: [fixtureQnnPullRequest31638]},
  {repository: fixtureQnnRepository, number: 42, snapshots: [fixtureQnnPullRequest42]},
  {repository: fixtureQnnRepository, number: 38, snapshots: [fixtureQnnPullRequest38]},
  {repository: fixtureQnnRepository, number: 29, snapshots: [fixtureQnnPullRequest29]},
]
