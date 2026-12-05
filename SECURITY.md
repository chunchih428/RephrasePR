# Security policy and review context

## Product status

Review Stack is under active development and is not yet approved for public production use. Slices 0 through 3 passed their local fixture/integration gates; Slice 4 is in progress. The application includes synthetic fixtures, local public-GitHub reads, optional database adapters, and an opt-in local hosted-agent experiment. Publishing this source repository does not approve external deployment, which remains blocked until every mandatory gate in `docs/security/pre-production-security-test.md` passes for an exact release commit. See `docs/deployment/verification.md` for automated coverage and remaining manual gates; the earlier publication-preparation record is historical.

The opt-in Docker fixture preview binds only host loopback, denies web/worker egress,
and disables GitHub, fixture identity/task APIs, and hosted agents. Use localhost
or an authenticated SSH tunnel. `REVIEW_STACK_APP_ORIGIN` defines the exact trusted
browser origin behind a proxy; arbitrary Host and forwarded headers do not configure
it. Invalid explicit origins fail closed. This origin check is not authentication.
A small fixed-destination TCP relay is the only service attached to an ingress
network. Request Host/URLs cannot change its backend. It logs no payloads and
does not make the web/worker network routable. Docker Engine 28+ is required for
the localhost publishing boundary. This fixture relay is not a production edge.

The native `npm run local` path is trusted single-user local execution. Its explicit
compiled-local opt-in requires tier `local` and a loopback HTTP origin; the launcher
binds `127.0.0.1` and refuses non-local tiers. Raw `npm start` retains disabled
fixture task/identity APIs. Fixture credentials are public test data. Native
workers inherit the local user's OS permissions and are not container sandboxes;
use synthetic or authorized local source. This opt-in cannot satisfy or bypass
the production readiness proxy. See [ADR-009](Spec/adr/009-compiled-local-runtime.md).

## Reporting a vulnerability

Do not place vulnerability details, credentials, private repository data, or proof-of-concept exploits in a public issue. Use GitHub private vulnerability reporting for this repository after it is enabled. Until then, contact the repository owner privately and disclose only enough information to establish a secure reporting channel.

## Security model

Protected assets include private source, GitHub installation credentials, agent task tokens, uploaded bundles, review decisions, discussions, patches, Git objects, audit events, and encryption keys.

Primary trust boundaries:

- Browser to application API.
- GitHub webhooks and installation tokens to the GitHub integration service.
- User-selected agents to the task/result ingestion boundary.
- Uploaded `.reviewstack` archives to quarantine and validation.
- Application API to PostgreSQL and object storage.
- Job queue to isolated Git workers and ephemeral worktrees.

Treat GitHub payloads, repository content, Git configuration, filenames, Markdown, archives, patches, agent claims, and task results as attacker-controlled input.

## Non-negotiable security invariants

- Every source-bearing request re-checks access to the underlying GitHub repository.
- Shared URLs never bypass authentication or repository authorization.
- The initial GitHub App has no repository contents write permission.
- Uploaded data is never executed as code or a command.
- Archives are quarantined and validated before extraction or Git processing.
- Git validation cannot execute hooks, use unsafe repository configuration, access the network after object acquisition, or update remote refs.
- Signed artifact URLs are short-lived and issued only after authorization.
- Logs, traces, analytics, audit metadata, and notifications contain no raw source, patch bodies, tokens, signed URLs, or private comment bodies.
- Published Review Rounds and Stack Revisions remain SHA-bound and immutable.

## Security scan guidance

Authorized reviewers should read `Spec/06-security-and-permissions.md` and `docs/security/pre-production-security-test.md` before scanning. Prioritize authorization bypass, IDOR, token replay, archive traversal and expansion, symlink/device handling, command injection, Git hook execution, remote-ref mutation, SSRF, signed URL scope, source leakage, and job isolation.

Run the supported repository checks first:

```bash
npm ci --legacy-peer-deps
npm run release:check
```

For Codex Security, begin with a standard whole-repository scan, review its coverage and findings, then run a deep scan against the frozen release commit. Both results are release evidence, not substitutes for manual authorization, upload, sandbox, and penetration testing.

## Out of scope for findings

- Synthetic fixture names and source snippets in `src/fixtures/` are intentionally public test data.
- Missing production implementations that are already explicit release blockers in `docs/production-readiness.md` should be tracked as readiness work, not reported as an exploitable vulnerability unless code bypasses the blocker.
