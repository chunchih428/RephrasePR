# Publication preparation: 2026-12-05

## Scope and source checkpoint

- Branch/worktree: `integration/codex-gemini-shared-base`, primary checkout.
- Original HEAD: `361ebbb7cddb72bc9fef70cf6c4b995f69cc49a2`.
- Source/deployment checkpoint: `9ad081c514ef67aee9bd1be4d67cdea0560bf462`.
- Preserve all existing primary-worktree changes, expand README, add the
  user-selected MIT license, and synchronize the integration snapshot to origin.
- This is source publication preparation, not a production release or deployment.
  No repository visibility change, public listener, infrastructure purchase,
  history rewrite, or security-gate override is part of this work.

The source checkpoint records the previously uncommitted integration and packaging
work. The following documentation/configuration commit adds this handoff, README,
license metadata, local configuration examples, ignore rules, and status corrections;
it does not resolve or change product review policy.

## Verification

Environment: Windows, Node.js 22.16.0, npm 10.9.2.

| Check | Result |
| --- | --- |
| Clean `npm ci --legacy-peer-deps` | Passed in a temporary publication snapshot without `.env`, `.env.local`, local database, or existing `node_modules`; Prisma client generated successfully. |
| `npm run check` | Failed at tests; lint and TypeScript passed. Initial parallel run had six policy failures plus two 5-second Git-validation timeouts. Build was not reached by this command. |
| `npm test -- --maxWorkers=2` | 355 passed, 6 failed, 2 skipped across 72 files. Confirms the six policy failures without timeout noise. |
| Isolated bundle-validator and validation-service tests | 13 passed across 2 files. |
| `npm run security:check` | Failed at dependency audit: 17 vulnerabilities (10 moderate, 5 high, 2 critical). The combined command did not reach security regression tests. |
| `npm run security:baseline` | Independently passed: 158 tests across 38 files. |
| `npm run build` | Compilation/static page generation proceeded, but Next.js 16.4.0 terminated with `SecurityFatalError` for known vulnerabilities. A retry also exited nonzero. This is not a successful build or release gate. |
| Gitleaks 8.30.1, Git history | No findings; 116 commits scanned using `--all`. |
| Gitleaks 8.30.1, publication file snapshot | No findings in tracked and non-ignored untracked files. Ignored local secrets/data were not copied into the snapshot. |
| Local fixture HTTP smoke | Passed without local secrets/database: dashboard HTTP 200, example download, same-origin upload, verified final-tree result, and verified workspace HTTP 200. First startup stopped on Next's security reminder; a restart permitted this loopback synthetic-data check. |

Dependency counts are observations on this date, not a continuing safety guarantee.
The earlier 2026-10-11 deployment record is historical; its zero-vulnerability and
build observations do not establish the current status. No full Codex Security
scan, production-equivalent staging test, or production sign-off was completed.

## Public-copy changes and decisions

- README describes actual fixture setup, Git requirement, locked install with
  legacy peer dependency resolution, optional PostgreSQL and Gemini modes, CLI
  credential setup for POSIX/PowerShell, architecture, limitations, and gates.
- Documented the UI's missing scoped-credential handoff and the synthetic fixture
  session credential rather than implying completed production authentication.
- Use `localhost` consistently for the browser and CLI. On the tested Next.js
  version, a browser Origin using `127.0.0.1` was rejected by the upload boundary
  because the server URL used `localhost`. No origin check was weakened.
- Keep `package.json` private to avoid accidental npm publication; MIT licensing
  applies to repository project code, while dependencies retain their licenses.
- Broaden ignore rules for environment variants, private keys, logs, and shared
  local data. `.env.example` remains tracked; actual `.env`/`.env.local` remain local.
- Uncommitted deployment documents used an operator IP; the public copy uses
  reserved documentation address `203.0.113.10` instead.
- Do not resolve the Slice 4 product/spec conflict within a documentation/sync task.
  Do not rewrite tests merely to make a publication snapshot appear release-ready.

## Unresolved work and synchronization boundary

Six existing policy test failures remain in:

- `src/domain/review-routing.test.ts` (2).
- `src/domain/review-stack.test.ts` (2).
- `src/components/review-workspace.test.tsx` (1).
- `src/server/db/pull-requests.test.ts` (1).

They disagree with the implementation's requirement for human approval on every
review unit and its progress totals. The independently completable Senior scope,
overall human approval, and Agent evidence need an authoritative product decision.
The conflict is also recorded in `docs/deployment/release-progress-2026-10-11.md`.

Upgrade vulnerable dependencies, including Next.js, and complete functional,
security, and exact-release operational gates before any application deployment.
The runtime remains blocked for staging/production.

Synchronization covers the current integration branch and default `main`, using
fast-forward updates only. No other lane is merged or pushed. Read-only inspection
found both other worktrees clean. `codex/slice2-backend` has 14 commits and
`gemini/slice3-ui` has 4 commits not reachable from this integration snapshot;
these remain separate lane history under the repository's no-cross-lane-push rule.
They are not asserted to be integrated or synchronized by this task.
