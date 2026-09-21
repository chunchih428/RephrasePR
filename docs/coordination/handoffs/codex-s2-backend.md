# Codex handoff: Slice 2 backend and security boundary

## Commit and scope

- Branch: `codex/slice2-backend`
- Execution baseline: `8213f81761175246d8cb37aeea2d4292dc646c39`
- Implementation commit: `cf1db7bc5c667958dea9909de566187ed55c8900`
- No dependency was added and `package-lock.json` did not change.
- Changed only the lane-owned paths: `src/server/github/**`, `src/server/auth/**`, `src/app/api/github/**`, `src/app/api/webhooks/github/**`, `schemas/github/**`, `prisma/schema.prisma`, `package.json`, and this handoff.

## Delivered behavior

- Narrow ports for GitHub identity, current installation/repository authorization, read-only repository/PR metadata, webhook delivery persistence, and Review Round persistence.
- Deterministic fixture adapters for authenticated/denied/unknown/stale access, installation-scoped GitHub reads, webhook delivery claims, and immutable Review Rounds.
- Central authorization service that denies unknown, denied, future-dated, and expired decisions. Import checks access before the GitHub read and again before persistence/response so a mid-request revocation exposes no private metadata.
- Read-only import bound to one exact Base/Head snapshot. The GitHub adapter advertises only `metadata: read`, `contents: read`, and `pullRequests: read`, and exposes no mutation operation.
- Raw-body HMAC-SHA256 webhook verification with strict signature syntax, constant-time digest comparison, a 1 MiB body limit, delivery-ID validation, payload hashing, and parse-after-verify ordering.
- Idempotent delivery persistence with collision detection: an identical delivery ID/body is a replay; the same delivery ID with different bytes is rejected.
- Installation-scoped repository resolution after webhook verification. Repository visibility and authorization boundary data are not trusted from the webhook payload.
- One Review Round per `(pullRequestId, baseSha, originalHeadSha)` tuple. A new tuple creates a new frozen record; current/historical state is derived from the PR's latest tuple and never written into an older round.
- Strict v1 JSON Schemas plus an OpenAPI 3.1 contract under `schemas/github/v1/`.
- Fixture-only route handlers:
  - `GET /api/github/repositories`
  - `GET /api/github/repositories/{owner}/{repository}/pull-requests`
  - `POST /api/github/import-pr`
  - `POST /api/webhooks/github`
- The fixture runtime is allowed only for local, non-production execution. Staging/production and `NODE_ENV=production` fail closed with `FIXTURE_MODE_DISABLED`.

## Implementation decisions

### Immutable historical state

The product flow says to mark an older round historical while the data model and lane gate require byte-for-byte immutability. This implementation does not update a Review Round. It updates only the mutable PR snapshot and derives a round's `current` or `historical` status by comparing its ID to `latestReviewRoundId`.

### Round identity

The authoritative identity is the PR/Base/Head tuple, not Head SHA alone. A base change with an unchanged head creates a different round. The in-memory adapter uses a deterministic digest ID; the Prisma target keeps the existing unique constraint on `(pullRequestId, baseSha, originalHeadSha)`.

### Webhook trust and durability

Only the exact raw bytes returned from `verifyGitHubWebhookSignature` can enter the ingestion service. Relational persistence stores safe normalized identifiers and `payloadSha256`, never raw payloads, secrets, or installation tokens. The route returns `202` only after its configured persistence port accepts the delivery. The current local adapter is intentionally memory-only, so production remains disabled until a transactional PostgreSQL adapter and persistent job enqueue exist.

### Out-of-order synchronization

Every worker read produces one complete PR snapshot. A later GitHub update creates another round. Older snapshots may create historical rounds but cannot regress the PR's latest tuple. Two different tuples with the same GitHub `updatedAt` fail with `SNAPSHOT_CONFLICT` rather than choosing silently.

### Safe not-found behavior

Repository authorization is resolved before repository/PR-specific existence information. Denied or unknown repository access returns `REPOSITORY_ACCESS_DENIED` with no repository, PR, round, source, summary, or discussion fields. `PULL_REQUEST_NOT_FOUND` is returned only after repository access is established.

## Public interfaces for integration

Primary TypeScript ports are in `src/server/auth/contracts.ts` and `src/server/github/ports.ts`:

- `GitHubIdentityPort.resolveBearerToken(token)`
- `RepositoryAuthorizationPort.checkRepositoryAccess(identity, locator, operation)`
- `RepositoryAuthorizationPort.listAccessibleRepositories(identity)`
- `GitHubReadPort.getRepository(locator)`
- `GitHubReadPort.listPullRequests(repository)`
- `GitHubReadPort.getPullRequest(repository, pullRequestNumber)`
- `ReviewRoundPersistencePort.synchronizePullRequest(repository, snapshot)`
- `WebhookDeliveryPersistencePort.createIfAbsent/claim/complete/ignore/fail/get`

The import response is version `1.0`:

```text
{
  protocolVersion,
  repository: { id, owner, name, visibility },
  pullRequest: { id, number, title, authorLogin, state, draft, base, head, updatedAt },
  reviewRound: { id, pullRequestId, baseSha, originalHeadSha, createdAt, status },
  roundCreated
}
```

The public repository DTO intentionally omits the GitHub installation ID. Gemini/UI view models must map from this DTO instead of importing server types. All API responses use `Cache-Control: no-store, max-age=0` and stable nested problems shaped as `{error: {code, message, retryAt?}}`.

## Persistence design

`prisma/schema.prisma` now describes:

- a GitHub installation authorization boundary without any installation token column;
- repositories related to an installation;
- mutable synchronized PR metadata and latest Base/Head refs;
- immutable Review Round tuple uniqueness;
- webhook deliveries unique by GitHub delivery ID with hash/reference, processing state, attempts, safe failure code, and optional repository/round relations.

No migration or Prisma runtime dependency was added because this repository intentionally defers the production persistence adapter. Required production work is listed below.

## Verification

- `npm run check` — passed.
  - ESLint passed with no warnings.
  - Strict TypeScript passed.
  - Vitest: 17 files, 67 tests passed.
  - Next.js 16.3.5 production build passed and emitted all four new routes.
- `npm run security:check` — passed.
  - `npm audit --audit-level=high`: 0 vulnerabilities.
  - Security baseline: 12 files, 51 tests passed.
- Adversarial coverage includes missing/malformed/tampered signatures, signed malformed JSON, replay, delivery-ID/body collision, concurrent duplicate delivery processing, concurrent duplicate round creation, installation/repository mismatch, access loss during import, stale/unknown authorization, exact-SHA head changes, old-round byte immutability, schema/implementation drift, and absence of GitHub write methods.
- `git diff --check` passed.
- Ownership audit from baseline found no changed path outside the assigned lane.

## Exact integration-owned requests

1. Add a durable PostgreSQL implementation of both persistence ports, a migration/backfill plan for the expanded Prisma schema, and transaction/unique-conflict tests. Validate/format the schema with the selected Prisma toolchain when that dependency is introduced.
2. Add a persistent `github-sync` job kind and worker in `src/server/jobs/**`. The webhook route must transactionally persist the delivery before acknowledgement and enqueue/process asynchronously; do not process GitHub synchronization in the request handler.
3. Implement the real GitHub App/OAuth boundary: callback allowlist, state/PKCE, secure server-side session, short-lived installation token provider, revocation, secret-manager loading/rotation, and current repository permission reads. Never persist installation tokens in application tables.
4. Implement the outbound GitHub HTTP adapter with GitHub-host allowlisting, redirect restrictions, timeouts, response/body limits, rate-limit mapping, and tests for unavailable/deleted/fork-head/force-push cases. The adapter must continue to expose no write methods.
5. Map API DTOs to Gemini's UI view models in an integration-owned adapter. Preserve `current`/`historical`, exact Base/Head SHA, denied, not-found, rate-limited, and lost-access distinctions without returning cached content on denied access.
6. Add opaque pagination to repository and PR lists before connecting a real GitHub installation; fixture lists are bounded but the production API must not rely on loading an installation's entire catalog.
7. Update shared runtime/readiness and production documentation only after the durable adapters, real authentication, monitoring, audit events, and incident controls exist. Do not advance the release stage merely because this fixture gate passes.

## Remaining risks and release status

- This is a production-shaped boundary, not a production GitHub connection. Real OAuth/App installation, durable persistence, async jobs, token management, outbound HTTP, audit storage, monitoring, and rate-limit retry are not implemented.
- Fixture state and webhook deliveries disappear on process restart. Therefore the local `202` proves ordering through the port, not production durability.
- The Prisma target has no generated migration yet; required-column rollout/backfill must be designed against the real database state.
- The repository/PR list contract is not paginated yet.
- A standard and deep Codex Security scan, authenticated DAST, manual auth/IDOR testing, webhook delivery testing against staging, backup/restore evidence, and an independent penetration test remain mandatory before release. An incomplete scan is a failed release gate.
- No real private repository data or credentials were used in this lane.
