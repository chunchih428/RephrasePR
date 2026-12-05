# Deployment and coverage remediation: 2026-12-05

- Branch/worktree: `integration/codex-gemini-shared-base`, primary checkout.
- Baseline: `ec11eaa31c51a69262b8a9a919799bd33572fa33`.
- Implementation checkpoint: `b49f8c69c8bf0690f5e26f9ea63c3772f72b1576`.
- Scope: restore unexpected failing checks, remediate vulnerable dependencies,
  fill critical automated coverage gaps, and make a restricted fixture preview
  reproducible from a clean checkout. No other lane is merged or pushed.

## Decisions

- Follow product Section 11.3, Section 13.3/AC-10, and the UI's authoritative
  Approval rule: every unit requires human approval; Senior scope is independent;
  agent pass never approves, and adverse agent evidence cannot block an authorized
  human approval. Reconcile stale lower-level gate text rather than skip tests.
- Add explicit total-human progress, retain Senior counts separately, reject
  empty-stack readiness, and preserve immutable agent evidence after approval.
  Retain existing role, exact-target, and routing-version authorization.
- Add a committed initial migration after discovering that the prior migration
  command applied nothing. No existing hosted database was changed or baselined.
- Set a canonical application origin for proxy/container deployment without
  trusting arbitrary Host or forwarded headers or disabling CSRF/origin checks.
- Keep production/staging fail-closed. An opt-in preview uses synthetic archives,
  loopback/SSH access, non-root/read-only execution, resource limits, and no egress.
- Upgrade Next.js/ESLint config to 16.5.0, Vite to 7.3.8, Vitest/coverage to 4.1.12,
  and compatible vulnerable transitive packages. Scope the patched Effect 3.22.6
  override to Prisma config; keep Prisma/client 6.19.3 with configuration and real
  migration/database verification. The Next lint glob adapter's actual plugin
  call sites retain compatibility coverage.

## Local verification

Windows Node.js 22.16.0 / npm 10.9.2; disposable PostgreSQL 16.15 on loopback,
containing only synthetic rows, independent of all preexisting databases.

- `npm run db:migrate`: initial migration applied successfully.
- `npm run db:check`: no schema difference.
- `npm run check`: passed, including lint, types, 439 tests across 75 files
  (database suite enabled, no skipped tests), coverage floors, and production build.
- `npm run security:check`: passed after expanding the baseline to include domain
  and real-Git context cases: 265 tests across 44 files; npm audit 0 vulnerabilities.
- V8 coverage: lines 77.33%, statements 75.06%, branches 65.89%, functions 84.21%.
  Domain: lines 96.35%, branches 91.11%, functions 100%. Security: 100%.
- Publication-file Gitleaks 8.30.1 scan: 0 findings.
- Documentation links and whitespace checks passed.
- The local preview-server action was rejected by automatic tool review without
  a detailed reason. Browser attempts against an absent local server therefore
  did not validate E2E behavior. Do not interpret those environment failures as
  a passing browser test; Linux container/browser checks are delegated to the
  committed GitHub Actions workflow, not asserted complete by this local record.

## Remote evidence and remaining work

The workflow for the published documentation commit (a descendant of the source
checkpoint above) runs fresh PostgreSQL migrations/drift/tests, coverage/build/audit,
full-history Gitleaks, Linux image builds, a Critical/High image vulnerability gate,
actual production-container boundary checks, preview fixture/worker/browser checks,
and restart persistence checks. Use its exact-commit result and retained artifacts
as remote evidence. A workflow definition or an in-progress run is not a pass.

See `docs/deployment/quick-start.md` for commands and `docs/deployment/verification.md`
for coverage scope. Production identity, current repository authorization, secret
management, encrypted durable artifacts/jobs, isolated untrusted Git workers,
operational recovery, full Codex Security standard/deep scans, manual DAST/penetration
tests, and independent exact-release sign-off remain mandatory. They are neither
implemented nor waived by the fixture preview or green automated unit tests.

## Follow-up: verified fixture round and runtime image

Implementation checkpoint: `b192431e44a84c47bb494b2b2b0132b921305aa9`.

A new real-Git regression demonstrated that a verified bundle's true Head was
absent from the shared layout's illustrative fixture history. The loader now
adds only the independently verified exact-bound fixture round as a draft and
leaves illustrative fixture objects unchanged. Missing/quarantined attempts do
not add a viewable round. HTTP smoke additionally checks actual workspace content
so a streamed 200 not-found page cannot pass by status alone.

Follow-up local `release:check` passed: 440 tests across 76 files with database
integration enabled, production build, 266 security baseline tests across 45 files,
and npm audit 0. Coverage: lines 77.45%, statements 75.21%, branches 66.06%,
functions 84.27%. Subsequent deployment-script changes passed lint/type checking;
their actual Linux behavior is checked by CI.

The first remote run for `0226ae974da668215a106b0a8d774f00cb82a56e` passed Linux
verification/secrets and built both images, then correctly failed the image gate.
Its retained report found Debian 12 OS findings and vulnerabilities under the
base image's bundled npm tree, which project npm audit cannot cover. No findings
were ignored. ADR-008 records the digest-pinned Alpine/musl replacement, available
APK updates, and removal of unused runtime npm/Corepack/Yarn. The workflow now
also migrates a fresh isolated PostgreSQL instance and runs an actual native
Prisma client query from the musl image. The workflow for the final descendant
commit remains the authoritative image/browser/native-runtime result.

## Follow-up: native Linux and lightweight runtime

Implementation checkpoint: `88cb30246818e88acde39f823e674e26fd39ecb8`.

Native Node.js 22 + Git is now the primary personal Linux installation. The
setup script preserves existing configuration, creates private defaults only
when absent, installs the lockfile, and builds without migrations or seeds.
The optimized loopback launcher explicitly enables local fixture task/review
adapters without changing raw production starts or non-local release gates.
ADR-009 records this scope. Native Linux CI exercises setup, real upload/worker,
scoped task issue/pull, and browser UI without an application image.

The `2c5500dc8635e11fbb4ea0a0929a4a6a7726b199` remote run passed Linux
verification/secrets and the Alpine Critical/High image scan (zero findings),
but rejected runtime connectivity before worker/browser tests. Docker's current
internal-only container publishing behavior required a separate fixed-backend
TCP ingress relay, leaving web/workers on the isolated network. Real streaming
and failed-upstream tests cover the relay; no payload is logged.

That image was also about 1.09 GB uncompressed. The new packaging reuses Next's
standalone files, adds only missing worker dependencies/assets, moves Prisma CLI
to separate migration tooling, and enforces measured 384/320 MiB image budgets.
Its actual Linux/native/container results must come from the new exact-commit CI;
these changes alone are not a passing image or production release assertion.

Local `release:check` passed on Windows Node.js 22.16.0: lint/types/build,
454 tests passed with only the three explicit database opt-in skips, coverage
lines 77.48%, statements 75.29%, branches 66.30%, functions 84.30%; security
baseline 283 tests passed across 48 files, npm audit zero vulnerabilities.
The earlier isolated-database run remains recorded above; fresh Linux CI enables
all database tests. Staged source Gitleaks scan and whitespace checks passed.
