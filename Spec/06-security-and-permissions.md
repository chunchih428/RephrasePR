# Review Stack — Security and Permissions

## 1. Security objectives

- A user can access source-bearing data only while they can access the underlying GitHub repository.
- Agent and bundle inputs cannot execute code on the server.
- Git processing cannot alter GitHub source refs.
- Review decisions and classification overrides are attributable and auditable.
- Private source does not leak through logs, analytics, notifications, or shared URLs.

## 2. Trust boundaries

Treat these inputs as untrusted:

- GitHub webhook payload until signature verification.
- Repository content and Git configuration.
- Uploaded `.reviewstack` bundles.
- Agent task results and claimed validation.
- Markdown, comments, filenames, and patches.
- Repository content sent to a hosted model and every hosted-model response.

The system trusts Git object calculations only after its own isolated verification.

## 3. GitHub permissions

Initial GitHub App permissions:

- Metadata: read.
- Contents: read.
- Pull requests: read.
- Checks: optional write for a summary/deep link.

Do not request repository contents write permission in the initial release. GitHub approval and merge remain in GitHub.

## 4. Product permissions

| Action | Minimum permission |
| --- | --- |
| View workspace/source | Current read access to repository |
| Generate/upload stack | Repository collaborator permitted by organization policy |
| Activate Stack Revision | Maintainer, PR owner, or configured review lead |
| Run low-level Agent Check | Reviewer/collaborator |
| Senior approve | User assigned/configured as Senior reviewer |
| Override classification | Senior reviewer; reason required |
| Create Review Direction | Reviewer/collaborator |
| Reply as PR owner | PR owner or authorized contributor |
| Export proposal patch | Repository collaborator with source access |
| Change repository policy | Repository administrator |

Exact GitHub-role mapping remains configurable. Deny by default when current access cannot be established.

## 5. Authorization behavior

- Check repository authorization on every source-bearing request or within a short policy-defined cache window.
- Re-check before issuing artifact access or performing sensitive mutations.
- Shared links identify a resource but never bypass authentication.
- Loss of repository access immediately blocks cached code and discussions at the next check.
- Agent task tokens are short-lived, capability-scoped, repository-scoped, and single-task.

## 6. Bundle and agent-result safety

- Upload to quarantine before parsing.
- Enforce compressed size, expanded size, member count, path length, and timeout limits.
- Reject traversal, absolute paths, links, devices, executables, nested archives, and unexpected files.
- Verify manifest schema and checksums.
- Never run uploaded scripts or commands.
- Render agent Markdown through a strict sanitizer.
- Treat claimed tree IDs, test results, and classifications as evidence requiring policy validation.

## 7. Git worker isolation

- Disable Git hooks and unsafe global/local Git configuration.
- Use job-specific ephemeral worktrees.
- Run as non-privileged user in an isolated container or sandbox.
- Disable network after required Git objects are fetched.
- Apply CPU, memory, disk, file count, and wall-time limits.
- Do not run repository build or test commands in the stack-validation path.
- Optional build/test execution requires a separate stronger sandbox and explicit enablement.

## 8. Secrets and encryption

- Keep GitHub App private key, installation tokens, remote agent credentials, and encryption keys in a secret manager.
- Never persist installation tokens in normal application tables.
- Encrypt databases, object storage, backups, and internal transport.
- Use short-lived signed artifact access bound to authorization checks.
- Redact credentials and signed references from logs and errors.
- Personal provider API keys are permitted only in local development as server environment variables. They are never exposed through browser configuration, persisted job payloads, task bundles, URLs, logs, diagnostics, or source-bearing prompts.
- Hosted source egress is disabled outside the local tier until repository-owner consent, provider retention policy, tenant isolation, encrypted credential storage, budgets, audit, and incident controls are implemented.

## 9. Audit requirements

Audit:

- Stack publication and activation.
- Senior approval and changes requested.
- Classification override.
- Agent task issuance and result identity.
- Review Direction state transitions.
- Proposal export.
- Permission and retention administration.

Audit payloads contain identities, resource IDs, checksums, and safe metadata rather than raw source or private comment bodies.

## 10. Retention and deletion

- Temporary task/result uploads expire automatically.
- Repository disconnection revokes access and schedules content cleanup under organization policy.
- Review history retention is organization-configurable.
- Deletion covers database references, object artifacts, and repository cache.
- Backups follow a documented expiry period.

## 11. Security acceptance gates

1. A user who loses GitHub repository access cannot retrieve cached source.
2. An unsafe archive is rejected before patch processing.
3. Git validation cannot run repository hooks or update remote refs.
4. Agent tokens cannot access another task or repository.
5. Shared URLs reveal no source without authentication and authorization.
6. Logs and analytics contain no raw patch bodies or tokens.
7. Every Senior approval and classification override is attributable.

## 12. Implementation-time detail

Threat-model each vertical slice before adding a new execution or data-sharing boundary. Add a security ADR only for a durable change such as enabling repository code execution or granting GitHub write permission.

## 13. Pre-production security gate

No public production release may proceed until `docs/security/pre-production-security-test.md` is completed against the exact release commit, artifact, configuration, and production-equivalent staging environment.

The gate requires automated dependency and static analysis, a standard and deep Codex Security scan with complete reviewed coverage, manual authorization and IDOR testing, hostile bundle/archive testing, Git worker isolation tests, authenticated DAST, source-leakage review, backup restoration, incident readiness, and independent penetration testing before the first public release.

Confirmed Critical or High findings block release. Medium findings require a named owner, expiry date, compensating control, and explicit security approval. Incomplete test or scan coverage is a failed gate, not a risk-free result.
