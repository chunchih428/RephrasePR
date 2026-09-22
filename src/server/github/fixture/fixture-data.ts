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

export const fixtureIdentityEntries: readonly FixtureIdentityEntry[] = [
  {
    token: FIXTURE_SESSION_TOKEN,
    identity: {provider: 'github', providerUserId: '1001', login: 'fixture-reviewer'},
  },
]

export const fixtureRepositoryGrants: readonly FixtureRepositoryGrant[] = [
  {providerUserId: '1001', repository: fixtureRepository},
  {providerUserId: '1001', repository: fixtureReviewStackRepository},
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

export const fixturePullRequestSequences: readonly FixturePullRequestSequence[] = [
  {repository: fixtureRepository, number: fixturePullRequest.number, snapshots: [fixturePullRequest]},
]
