# Production readiness

**Current verdict:** foundation ready for continued development; **not approved for external production traffic**.

Production-ready means the exact deployed commit has passed functional, security, privacy, reliability, operational, and recovery gates in a production-equivalent staging environment. A successful build or vulnerability scanner alone is insufficient.

## Implemented foundation

- Strict TypeScript, lint, unit tests, and repeatable production build.
- Request-scoped Content Security Policy nonce and baseline browser security headers.
- Minimal non-cached health endpoint.
- PostgreSQL/Prisma schema, generated runtime client, and local database adapters for mirrored PRs, rounds, stacks, and review state. These development adapters do not establish production authorization, encrypted storage, durable worker isolation, or release readiness.
- Content-addressed local object-store adapter with traversal protection.
- Idempotent fixture job queue with lease ownership tests.
- Versioned `.reviewstack` JSON Schemas, checksum validation, and strict archive member/size/path/type limits.
- Deterministic fixture Git bundle plus isolated local worker process, disabled hooks/config, ephemeral worktrees, sequential patch application, and exact final-tree verification.
- Fail-closed publication: invalid archives, failed patches, and tree mismatches produce safe diagnostics and never become reviewable.
- Versioned, read-only GitHub API contracts; deny-by-default identity/repository authorization ports; exact-SHA PR import; HMAC-verified and idempotent webhook ingestion; immutable Review Round fixture persistence; and adversarial authorization/replay/concurrency tests.
- Fixture-driven GitHub repository, PR, and Review Round UI with explicit current/historical/stale/degraded/lost-access states and a DTO-to-view-model integration boundary.
- Versioned Slice 3 `generate_stack` task/result/OpenAPI contracts, local fixture task broker, runnable CLI/reference SKILL, provider-neutral validation gate, and persistence target for exact repository/PR/round/Base/Head binding, retryable invalid attempts, one successful immutable published draft per task, and compare-and-swap Stack activation. These prove the local slice gate only; they are not production identity, persistence, queue, object-storage, or worker adapters.
- Production and development-tool dependency audit gate.
- Fail-closed runtime guard: the current build returns `503` when configured as `staging` or `production`.
- CI and dependency update automation.
- Initial PostgreSQL migration and fresh-database/drift/cascade-isolation checks in CI.
- Coverage floors, full-history secret scanning, Linux image build/vulnerability scan,
  production-boundary HTTP tests, and browser/worker fixture checks. Exact-commit
  workflow results are evidence; definitions alone are not a pass.
- Optional resource-limited, non-root, read-only, network-isolated fixture preview
  through localhost or SSH. This does not enable external production traffic.
- Persistent security context in `SECURITY.md` and a pre-production test plan.

## Release blockers

The application must not receive real private repository data or external production traffic until all of the following are implemented and tested:

| Area | Required state | Owning slice |
| --- | --- | --- |
| Authentication | Replace the tested Slice 2 fixture port with a production identity provider, secure session lifecycle, CSRF protection, logout and revocation | Slice 2 production adapter |
| Repository authorization | Replace the tested deny-by-default fixture port with current GitHub access checks on every source-bearing request and artifact grant | Slice 2 production adapter |
| Secrets | Secret manager, rotation procedure, environment separation, no long-lived installation token storage | Slice 2 production adapter |
| Database | Production PostgreSQL adapter, migrations, backups, restore exercise, least-privilege role | Slices 1–2 |
| Object storage | Private encrypted bucket, repository namespace isolation, short-lived signed access, retention deletion | Slice 1 |
| Bundle ingestion | Replace the tested local quarantine adapter with encrypted durable storage; add edge rate/concurrency limits and retention deletion | Production hardening |
| Git workers | Replace local process isolation with non-privileged containers, network denial, OS CPU/memory/disk/file quotas, and a durable cleanup sweeper | Production hardening |
| Jobs | Persistent transactional queue, leases, retry policy, poison-job handling, idempotency and monitoring | Slice 1 |
| Agent task broker | Implement authenticated `generate_stack` issue/status/pull/result endpoints, high-entropy short-lived task tokens with digest-only storage, expiry/revocation, exact-SHA binding, and durable idempotency | Slice 3 |
| Agent result persistence | Transactional Agent Task/attempt/publication storage, encrypted ZIP quarantine, one-success constraint, safe diagnostics, retry retention, and cleanup | Slice 3 |
| CLI | Secure OS-appropriate credential storage, login/logout/revocation, task pull, offline validate/pack, idempotent push, stable JSON errors, and restrictive local file permissions | Slice 3 |
| Stack activation | Transactional compare-and-swap implementation, append-only activation audit, authorization tests, concurrency tests, and review-state warning behavior | Slice 3 |
| Agent interoperability | Two independent fixture producers must use the same schemas, deterministic validator, normalized persistence path, and renderer with no provider-specific bypass | Slice 3 |
| Audit | Attributable security and review events without source or secret content | Slices 2–4 |
| Abuse controls | Request/upload limits, rate limits, timeouts, concurrency quotas and denial-of-service tests | Slices 1–2 |
| Observability | Redacted logs, metrics, alerts, runbooks and incident ownership | Slices 1–2 |
| Release security | Complete `docs/security/pre-production-security-test.md` with recorded evidence and sign-off | Every release |

## Deployment rules

- Fixture mode may be deployed only to an access-controlled preview environment with synthetic data.
- Set `REVIEW_STACK_DEPLOYMENT_TIER` explicitly. The current local slices permit only `local` and access-controlled `preview`; `staging` and `production` fail closed until the release blockers are implemented.
- Staging and production use different GitHub Apps, databases, buckets, encryption keys, tokens, and callback URLs.
- Production deploys use immutable artifacts tied to a Git commit SHA; no build occurs from a mutable working directory.
- Rollback is rehearsed and must not revert database state unsafely.
- Every schema migration documents forward and backward compatibility and a recovery path.
- The reverse proxy or platform edge enforces TLS, request body limits, slow-client protection, and rate limiting before Next.js.

## Evidence retention

Keep CI results, dependency/SAST reports, Codex Security coverage and findings, DAST and manual test notes, risk acceptances, backup-restore evidence, and approver identities with the release record. Reports must not embed private source or secrets.
