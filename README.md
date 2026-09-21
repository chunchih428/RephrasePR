# Review Stack

Review Stack is a GitHub-connected review workspace that reorganizes a large pull request into a verified sequence of high-to-low review decisions. This repository implements the Slice 0 foundation, the local Slice 1 bundle-validation workflow, and the locally integrated Slice 2 read-only GitHub/immutable-round fixture boundary from `Spec/07-implementation-plan.md`.

## Run locally

Requirements: Node.js 22 or newer and npm 10 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. Choose **Upload result**, download the valid fixture bundle from the dialog, and upload it. The application quarantines the archive, validates it in a separate local worker, applies all patches in an ephemeral Git worktree, verifies the final tree, and then exposes the Review Stack and Original Diff. GitHub, PostgreSQL, and object storage are not required for this fixture workflow.

Regenerate the deterministic Git and `.reviewstack` fixtures with:

```bash
npm run fixture:build
```

## Quality checks

```bash
npm run check
```

This runs lint, strict TypeScript checking, domain tests, and a production build.

For dependency and HTTP security baselines:

```bash
npm run security:check
```

Before a release candidate, run the combined gate:

```bash
npm run release:check
```

The coded foundation is suitable for continued production engineering, but the product is not approved for external production traffic yet. Authentication, current GitHub repository authorization, production-grade encrypted quarantine, container-isolated Git workers, durable storage/jobs, and the recorded pre-production security test are mandatory release blockers. See `docs/production-readiness.md` and `docs/security/pre-production-security-test.md`.

## Repository map

- `Spec/` — authoritative product and engineering specification pack.
- `docs/design/` — slice-specific implementation decisions.
- `src/domain/` — framework-independent review types and rules.
- `src/fixtures/` — representative presentation data.
- `fixtures/` — deterministic Git bundle and valid portable Review Stack fixture.
- `schemas/` — versioned machine-readable portable bundle contracts.
- `src/components/` — Primer-composed product UI.
- `src/server/` — storage, queue, and repository ports/adapters.
- `prisma/` — PostgreSQL model introduced for the active slice. The runtime client is intentionally deferred until the production persistence adapter is implemented, keeping unused database tooling out of the shipped dependency graph.
- `SECURITY.md` — threat boundaries, security invariants, and scanner context.
- `docs/production-readiness.md` — implemented foundation and release blockers.
- `docs/security/` — mandatory pre-production security test and sign-off gate.

The database schema records the Slice 1 production persistence target, but fixture mode uses an atomic local adapter under ignored `.data/`. It intentionally does not require a running database. Copy `.env.example` only when working on a persistence adapter.
