# Codex handoff: durable generated Review Stacks

## Commit and scope

- Branch: `integration/codex-gemini-shared-base`
- Implementation commit: `7169690`
- Scope: Slice 4 persistence and recovery for generated Agent Tasks, validation attempts, immutable Stack Revisions, Rephrased Commit metadata, Background Jobs, and Active Stack selections.
- No dependency or schema change was made.

## Delivered behavior

- `Generate in background` writes the exact-SHA Agent Task and a source-free Background Job record to PostgreSQL before the hosted worker is started.
- A verified `.reviewstack` result is persisted as immutable relational metadata while the source-bearing bundle and normalized workspace remain in the artifact store identified by a relative object key.
- Task, result-attempt, Stack Revision, Rephrased Commit, and Active Stack projections can be rehydrated into the local execution cache after a Node.js process restart.
- Agent Task status, bundle download, result submission, revision listing, activation, and Stack Revision pages hydrate durable state before using the existing Slice 4 services.
- Stack Revision pages require matching verified DB metadata and a ready artifact before reading the source-bearing workspace.
- Idempotent replays reuse the published revision instead of rewriting it on every page load.
- Database job payloads contain IDs and immutable SHAs only. They do not contain source, patches, task bearer tokens, or provider credentials.

## Persistence boundary

- PostgreSQL is authoritative for workflow state and immutable Review Stack metadata.
- The local development artifact store under `.data/reviewstack/attempts` remains authoritative for the generated bundle and workspace content. This survives browser and local server sessions on the same durable filesystem.
- A production multi-host deployment still requires the existing artifact port to be backed by durable object storage. Storing source-bearing bundles directly in PostgreSQL is intentionally not part of this change.

## Verification

- `npm run check`: passed; 53 test files and 235 tests passed, followed by a successful Next.js production build.
- `npm run security:baseline`: passed; 30 test files and 116 tests passed.
- `git diff --check`: passed.
- Process-restart smoke test against the configured PostgreSQL database:
  - durable task `task_d469cdd5060f402a96456f69bad93462` rehydrated as `succeeded`;
  - immutable revision `c6ec00d62b070d6f33b5a361884bbece` rehydrated with two review units;
  - task and Stack Revision routes both returned HTTP 200 after restarting Next.js;
  - no new Gemini generation request was sent during the smoke test.

## Security gate status

- `npm run security:check` is blocked by npm advisory `GHSA-ggr8-5vv4-36mx`: Prisma CLI 6.19.3 currently resolves `deepmerge-ts` 7.1.5.
- npm proposes a forced downgrade to Prisma 6.12.0 as the automated fix. That is a breaking toolchain change and was not applied implicitly.
- This remains a release blocker under `SECURITY.md`; the passing security baseline is not recorded as a substitute for the failed dependency audit.
- The exact release SHA still requires every check in `docs/security/pre-production-security-test.md`, including the standard and deep Codex Security scans.

## Remaining production work

1. Replace the local artifact-store implementation with encrypted durable object storage and short-lived authorized reads before a multi-host deployment.
2. Resolve the Prisma/deepmerge dependency advisory through a tested Prisma upgrade, compatible override, or upstream patched release.
3. Add production job leasing, retry/dead-letter behavior, and restart recovery; the current hosted worker is deliberately local Slice 4 behavior.
4. Persist the remaining human review details through the review-routing persistence boundary before claiming complete production review durability.
