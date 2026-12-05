# Deployment-first preparation evidence — 2026-10-11

This records preparation of a dirty working tree, NOT an approved release commit.
No application was deployed to the public host, no public website listener was
opened, and no later product feature was enabled. The user requested prioritizing
deployment while deferring the domain. Security gates remain mandatory.

The working tree is based on commit `361ebbb7cddb72bc9fef70cf6c4b995f69cc49a2`;
that is NOT the SHA of these uncommitted changes. The tested lockfile SHA-256 is
`0b53f6323e5791538e65477e9a8f6fbc6965d5de3bdce24b8ac1eeb141d600bf`.

## Dependency remediation

- Next.js and its ESLint config: 16.3.5 → 16.4.0.
- `sharp`: pinned to 0.35.5; `source-map-js`: pinned to 1.2.2.
- Only `@prisma/config`'s `deepmerge-ts` dependency is overridden to 8.0.0.
  Prisma and the generated client remain at 6.19.3; normal merges and recursive
  configuration graphs have regression coverage.
- Unpatched `braces` was removed with its `micromatch`/`fast-glob` dependency path.
  The Next 16.4 lint plugin's sole `globSync(..., {onlyDirectories: true})` use is
  backed by a deliberately narrow local adapter using pinned tinyglobby 0.2.17.
  It prevents tinyglobby's default directory expansion, preserves absolute roots,
  strips directory markers, rejects unsupported operations, and keeps all original
  Next lint rules enabled. Tests exercise actual plugin root resolution and enforce
  its internal-navigation rule with globbed roots. This is not a drop-in replacement
  for the complete fast-glob API; re-audit plugin call sites on every Next upgrade.
- A direct local dev dependency and `$fast-glob` override make the adapter location
  reproducible. A stale nested alias in the newly modified lockfile was removed;
  `npm ci --legacy-peer-deps` rebuilt dependencies and confirmed the adapter is used.
  Clean installation passed on Windows; Linux installation remains unverified.

`npm run security:check` passes: npm audit reports **zero known vulnerabilities**,
and 158 baseline tests across 38 files pass. This is not a complete security review.

Primary advisory references:

- [Next ImageResponse advisory](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j)
- [Next 16.4 release](https://github.com/vercel/next.js/releases/tag/v16.4.0)
- [Sharp advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w)
- [Source-map advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q)
- [Deepmerge advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)
- [Unpatched braces advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
- [Tinyglobby upstream API](https://github.com/SuperchupuDev/tinyglobby)

## Runtime boundary correction

The release proxy previously excluded APIs and requests with prefetch headers.
It now covers pages, API reads/writes, Server Actions, image optimization, and
prefetches; only public build-time static chunks and the favicon are exempt.
Rejected responses are non-cacheable. This is a readiness backstop, not a replacement
for production authentication or repository authorization at each operation.

Sixteen boundary tests pass using Next's actual matcher utility (currently exported
as `unstable_doesMiddlewareMatch`, despite the bundled guide's renamed example).
`scripts/check-release-boundary.mjs` also passed against the locally built Next
production server on loopback port 3001. Pages, APIs, images, and prefetch variants
returned 503 `RELEASE_GATE_INCOMPLETE` with `Cache-Control: no-store`. The temporary
server was stopped afterward. These checks did not exercise real private data.

## Build and packaging

- `npm run check`: lint/typecheck pass; 355 tests pass, 6 fail, and 2 are skipped.
  The same six existing review-policy failures remain; no new test failed.
- `npm run build`: separately passes with Next 16.4.0 on Windows.
- Local development was restored on port 3000; health and the requested PR 745
  overview both returned HTTP 200 after the dependency and proxy changes.
- Standalone output is opt-in via `REVIEW_STACK_STANDALONE=1` so Windows development
  does not require relocating symlinks or copying platform-specific generated code.
- `.dockerignore` is default-deny and excludes secrets, generated Windows client,
  local data, tests, node_modules, Git history, and unselected files.
- The multi-stage Dockerfile generates Prisma inside Linux, pins the official Node
  base image digest, requires a 40-character release SHA label, defaults to the
  blocked production tier, disables fixture GitHub/hosted AI modes, and runs as `node`.
- The pinned Node index digest was read through Docker registry metadata on the
  actual amd64 host. Its amd64 manifest was identified, not container-scanned.
- Dockerfile plus `.dockerignore` were uploaded to the new directory
  `/root/review-stack-packaging.GbAl4b`. `docker build --check` passed without warnings.
  This was syntax/static validation only; no build stages ran, no application image
  was created, and no application source or secrets were uploaded.
- `compose.packaging.yaml` passed `docker compose config --quiet` through stdin on
  the host. It binds only loopback, denies egress with an internal network, drops
  capabilities, uses non-root/read-only execution, and sets resource/logging limits.
  It has no edge, database, secrets, or workers and is NOT the production topology.

A clean Linux image build, standalone runtime/native dependency test, artifact scan,
SBOM, load test, and single-host capacity assessment remain required. Do not compile
the full application on the existing 1 GB host without first proving safe capacity.

## Review-policy conflict requiring resolution

The user-owned domain implementation now counts every Rephrased Commit as requiring
human Approval and keeps Agent Check as reference-only evidence. Existing tests and
the Slice 4 gate still assert an independently completable Senior scope, and one
test allows Agent Check alone to make overall work ready. These cannot be treated
as interchangeable metrics. Stop changes at this feature: retain independent Senior
scope where required, explicitly define total-human-approval progress and overall
readiness from the authoritative product intent, then update code/tests together.
Do not restore Agent Check-as-Approval or blindly rewrite expectations to release.

## External setup and remaining release gates

The user confirmed no GitHub App/OAuth App exists. Registration instructions are in
[GitHub App setup](github-app-setup.md); App ID, Client ID, and slug are safe to share,
but all secrets require an encrypted, access-controlled handoff outside chat/builds.
The reserved HTTPS callback is not live. No domain purchase is required for the
planned IP-certificate route, but automated renewal and TLS tests are still pending.

The plugin-management skill found Codex Security available but not installed and
requested installation. Standard/deep coverage is therefore incomplete, not a pass.

Production identity, current repository authorization, secret management, durable
database/jobs/quarantine, encrypted artifacts/backups, isolated Git workers, abuse
controls, monitoring/incident ownership, restore/rollback, exact-SHA clean CI, full
security scans/manual tests and sign-offs remain blockers. Registration alone does
not make this implementation safe to expose. No release checklist box is approved
by this preparation record.
