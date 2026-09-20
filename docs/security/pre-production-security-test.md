# Pre-production security test and release gate

Run this checklist after feature freeze against the exact commit and production-equivalent staging configuration. Repeat the affected sections after any code, dependency, permission, infrastructure, or configuration change.

## 1. Freeze and scope

- [ ] Record release commit SHA, container/artifact digest, dependency lockfile checksum, migration version, and environment configuration revision.
- [ ] Confirm the working tree is clean and CI built the same commit being tested.
- [ ] Confirm staging uses production topology but separate GitHub App, credentials, database, bucket, keys, and callback URLs.
- [ ] List public endpoints, authenticated endpoints, webhooks, uploads, workers, outbound destinations, data stores, and administrative operations.
- [ ] Update `SECURITY.md` and the threat model for new assets, attacker-controlled inputs, trust boundaries, and abuse cases.

## 2. Automated gates

- [ ] `npm ci --legacy-peer-deps` succeeds from a clean checkout.
- [ ] `npm run release:check` passes.
- [ ] Production and development-tool dependency audit has no Critical or High finding.
- [ ] GitHub secret scanning and push protection are enabled.
- [ ] GitHub CodeQL default setup is enabled for TypeScript/JavaScript, runs on protected/default branches and pull requests, and has no unresolved release-blocking finding.
- [ ] Container, base image, infrastructure-as-code, and deployed artifact scans have no unresolved Critical or High finding.
- [ ] Generate and archive an SBOM for the release artifact.

## 3. Codex Security skill gates

The Codex Security plugin is the preferred repository-wide AI-assisted review. Use an authorized repository only.

1. Standard scan:

   ```text
   Use $codex-security:security-scan to scan this repository for security vulnerabilities. Read SECURITY.md first and prioritize repository authorization, bundle ingestion, Git worker isolation, artifact access, token replay, and source leakage.
   ```

2. Triage findings, confirm coverage includes application, API, worker, storage, schema, and deployment code, then fix or document false positives.
3. Deep scan on the frozen release commit:

   ```text
   Use $codex-security:deep-security-scan to run a deep security scan of this repository. Read SECURITY.md and docs/security/pre-production-security-test.md first. Treat incomplete coverage as a release failure.
   ```

- [ ] Standard scan complete; report and coverage archived.
- [ ] Deep scan complete; report and coverage archived.
- [ ] No open confirmed Critical or High finding.
- [ ] Every accepted Medium risk has an owner, expiry date, compensating control, and security approver.

## 4. Authentication, session, and authorization

- [ ] Test unauthenticated, expired, revoked, disabled, and cross-account sessions.
- [ ] Session cookies are `Secure`, `HttpOnly`, appropriately `SameSite`, rotated after authentication, and invalidated on logout/revocation.
- [ ] State-changing requests reject CSRF and cross-origin attempts.
- [ ] OAuth state, PKCE where applicable, callback allowlists, and redirect handling resist login CSRF and open redirects.
- [ ] Test every action in the permission matrix with repository outsider, reader, collaborator, PR owner, senior reviewer, maintainer, and administrator roles.
- [ ] Attempt IDOR by replacing repository, PR, round, stack, commit, task, direction, proposal, artifact, and job identifiers.
- [ ] Loss of GitHub repository access blocks cached source and signed artifact access on the next policy check.
- [ ] Agent tokens are short-lived, single-task, capability-scoped, repository-scoped, non-enumerable, and resistant to replay.

## 5. Upload and agent-result abuse

- [ ] Reject absolute paths, `..` traversal, duplicate normalized paths, reserved device names, Unicode/path ambiguity, symlinks, hard links, devices, executables, nested archives, and unexpected members.
- [ ] Enforce compressed bytes, expanded bytes, compression ratio, member count, individual member size, path length, nesting depth, CPU, disk, memory, and wall-time limits.
- [ ] Validate archive signatures/magic, schema version, media type, checksums, SHA binding, dependency graph, patch format, and declared counts without trusting filename extensions.
- [ ] Store uploads in quarantine outside the webroot and outside executable locations.
- [ ] Scan quarantined content for malware where organizational policy requires it.
- [ ] Confirm no uploaded script, command, repository hook, Markdown, filename, patch, or agent instruction executes on server or browser.
- [ ] Fuzz malformed archives, JSON, patches, Unicode filenames, large diffs, and repeated idempotency keys.

## 6. Git worker isolation

- [ ] Run as a non-privileged identity in an isolated sandbox/container with a read-only base filesystem.
- [ ] Disable system, global, and repository Git hooks and unsafe configuration; test malicious hook and configuration fixtures.
- [ ] Fetch only through the authorized GitHub credential boundary, then block worker network egress.
- [ ] Verify a job cannot read another repository cache, worktree, artifact, environment variable, token, or job payload.
- [ ] Enforce CPU, memory, process, file, disk, and time quotas; test patch and object expansion denial-of-service.
- [ ] Verify validation never updates remote refs and never persists credentials in Git config or URLs.
- [ ] Crash and retry workers; confirm partial results cannot publish and abandoned worktrees are removed.

## 7. API, browser, and content security

- [ ] Verify CSP is enforced without browser violations on every primary route; production has no `script-src 'unsafe-inline'` or wildcard script origin.
- [ ] Verify HSTS at the TLS edge, `nosniff`, clickjacking protection, referrer policy, permissions policy, and cache controls for authenticated/source-bearing responses.
- [ ] Test XSS in Markdown, titles, filenames, branch names, agent evidence, error details, and diff content.
- [ ] Test SQL/command/header/log injection, mass assignment, method confusion, content-type confusion, pagination abuse, and unsupported protocol versions.
- [ ] CORS is absent unless explicitly required; any allowed origin is exact and credential behavior is tested.
- [ ] Rate limits and body/time limits protect authentication, import, task, upload, webhook, artifact, diff, and search endpoints.
- [ ] DAST is run against staging by an authorized tester; authenticated and unauthenticated coverage is recorded.

## 8. GitHub, webhooks, and outbound access

- [ ] GitHub App permissions match `Spec/06-security-and-permissions.md`; contents write permission is absent.
- [ ] Verify webhook signature before parsing/processing, reject replay/duplicate delivery safely, and use bounded payload handling.
- [ ] Installation token scope and lifetime are minimized; tokens are never stored in normal tables or logs.
- [ ] Outbound HTTP uses explicit host/protocol allowlists, redirects are bounded, DNS/IP changes are considered, and metadata/private-network SSRF is blocked.
- [ ] GitHub unavailability, permission changes, rate limits, deleted repositories, force pushes, and unavailable fork heads fail closed.

## 9. Data protection, privacy, and observability

- [ ] Database, object storage, backups, and internal transport encryption are verified.
- [ ] Database roles and bucket policies are least privilege; direct public object access is impossible.
- [ ] Signed URLs are short-lived, repository-bound, content-disposition safe, non-cacheable where needed, and revoked by authorization loss.
- [ ] Logs, traces, metrics, analytics, errors, notifications, and audit events contain no source, patches, comments, tokens, cookies, credentials, signed URLs, or sensitive filenames beyond approved metadata.
- [ ] Retention, repository disconnection, user deletion, and legal-hold behavior are tested end to end.
- [ ] Backup restore, key rotation, credential rotation, and disaster recovery are exercised and timed.

## 10. Operational and penetration testing

- [ ] Alerts exist for authentication anomalies, denied access, upload rejection, validation failures, worker crashes, cleanup lag, unexpected egress, rate limiting, and secret exposure.
- [ ] Incident response runbook names owners, containment steps, credential rotation, customer communication, evidence preservation, and recovery verification.
- [ ] An independent reviewer performs an authorized penetration test covering the highest-risk trust boundaries before first public release and after material boundary changes.
- [ ] Load and abuse testing verifies queue backpressure, repository cache quotas, upload concurrency, large diff behavior, database pools, and graceful degradation.
- [ ] Rollback and forward-fix procedures are rehearsed without violating immutable review history.

## 11. Release decision

Release is blocked when any of these is true:

- A Critical or High vulnerability is confirmed and unresolved.
- Security scan or manual test coverage is incomplete.
- Repository authorization, upload quarantine, Git worker isolation, or secret handling gates are unverified.
- A Medium risk lacks written, expiring acceptance and compensating controls.
- Backup restoration, rollback, monitoring, or incident ownership is untested.
- Evidence refers to a different commit, artifact, configuration, or environment than the release candidate.

Sign-off requires engineering owner, security reviewer, operations owner, and product owner names plus date, release SHA, artifact digest, residual risks, and rollback reference.
