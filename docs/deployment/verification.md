# Deployment verification and coverage

This matrix describes automated evidence for the current Slice 4 development
snapshot. Historical failures remain in the dated publication record; they are
not accepted test failures or disabled assertions in the new suite.

| Boundary | Automated verification |
| --- | --- |
| Review policy | Independent Senior subset, human approval on every unit, agent-only pass cannot complete work, adverse evidence does not prevent authorized approval, routing-version invalidation, empty stack not ready. |
| Comments | Bounds and control characters, unsafe file paths, immutable file/line/side anchors, submitted comment persistence through existing service tests. |
| Credentials | Explicit absolute credential path, signed-out/malformed/directory cases, atomic replacement, POSIX file permissions, safe storage failure messages. |
| Source context | Real Git-object reads for bounded gaps, invalid repository bindings and immutable file/tree identifiers, oversize files/gaps, absent source lines. |
| Database | Initial migration on fresh PostgreSQL 16, schema drift rejection, real deletion of an approved active stack with cyclic event/state references, neighboring-PR and shared-artifact isolation; actual musl Prisma schema engine migration and native client query from the preview image. |
| Origin | Exact configured application origin, loopback development support, hostile Host/forwarded-header rejection, invalid configuration fails closed, required upload Origin. |
| Release boundary | Actual Linux production container returns non-cacheable 503 on pages/APIs/images, GET/POST/DELETE/OPTIONS, normal and prefetch requests. |
| Preview runtime | Non-root/read-only/resource-limited/internal-network Compose instance; packaged static assets and local Git worker; upload to final-tree verification and actual workspace content (not just a streamed HTTP 200); exact fixture Head available in the layout; persisted artifacts after restart. |
| Browser | Chromium clicks the hydrated upload UI, uploads the deterministic bundle, opens the verified workspace, checks Original Diff navigation and absence of uncaught page errors. |
| Dependencies and history | Locked install, npm audit, pinned base image, Trivy Critical/High image gate, checksum-verified Gitleaks scan of Git history. |

`npm run check` runs lint, strict types, V8 coverage, and production build.
`npm run security:check` audits dependencies and runs security regression tests.
`npm run release:check` combines them. The default local suite explicitly skips
the database integration suite unless enabled; CI sets the opt-in and supplies a
fresh service, so those tests must execute there. `npm run test:database` refuses
to run without explicit database URLs instead of silently skipping.

Coverage includes domain, server, security, config, and CLI code, including
unimported files. Synthetic fixture adapters and test files are excluded. Global
floors are lines 77%, statements 75%, branches 65%, functions 84%, with stronger
domain/security/auth floors. Separate worker processes, browser behavior, and
container OS/native dependencies need integration evidence as well; their
execution is not falsely counted as V8 unit coverage. Reports are retained as
GitHub Actions artifacts tied to the checked-out commit.

## Evidence and remaining manual gates

Local remediation verification on 2026-12-05 used Windows Node.js 22.16.0,
npm 10.9.2, and an isolated PostgreSQL 16 instance containing only test rows.
The source checkpoints and local results are recorded in the
[remediation handoff](../coordination/handoffs/deployment-remediation-2026-12-05.md).
The GitHub Actions run for the exact published commit is the Linux/container
evidence; an unexecuted workflow is not a passing result.

The first image scan rejected the Debian 12 candidate for OS findings and the
base image's bundled npm tree. [ADR-008](../../Spec/adr/008-minimal-fixture-container-runtime.md)
records the Alpine/musl runtime change and removal of unused package managers.
The Critical/High gate includes unfixed findings; no ignore list or severity
relaxation was introduced. The rejected scan remains a historical workflow artifact.

Production remains blocked by secure identity/session lifecycle, current GitHub
repository authorization, secret management, encrypted durable artifacts/jobs,
container-isolated untrusted Git processing, rate/concurrency controls,
monitoring/incident ownership, restore/rollback exercises, complete standard/deep
Codex Security coverage, authenticated DAST/manual penetration testing, and
independent release sign-off. These are explicit remaining coverage and
implementation gaps, not covered by the fixture preview or a global percentage.
See [the exact-release checklist](../security/pre-production-security-test.md).
