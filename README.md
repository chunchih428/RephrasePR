# Review Stack

Review Stack is a GitHub-connected review workspace that reorganizes a large pull request into a verified sequence of high-to-low review decisions. This repository currently implements **Slice 0** from `Spec/07-implementation-plan.md` as a local coded design.

## Run locally

Requirements: Node.js 22 or newer and npm 10 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The home page links to a fully local fixture PR workspace; GitHub, PostgreSQL, and object storage are not required to view it.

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

The coded foundation is suitable for continued production engineering, but the product is not approved for external production traffic yet. Authentication, current GitHub repository authorization, bundle quarantine, isolated Git workers, production storage/jobs, and the recorded pre-production security test are mandatory release blockers. See `docs/production-readiness.md` and `docs/security/pre-production-security-test.md`.

## Repository map

- `Spec/` — authoritative product and engineering specification pack.
- `docs/design/` — slice-specific implementation decisions.
- `src/domain/` — framework-independent review types and rules.
- `src/fixtures/` — representative local PR data.
- `src/components/` — Primer-composed product UI.
- `src/server/` — storage, queue, and repository ports/adapters.
- `prisma/` — PostgreSQL model introduced for the active slice. The runtime client is intentionally deferred until the production persistence adapter is implemented, keeping unused database tooling out of the shipped dependency graph.
- `SECURITY.md` — threat boundaries, security invariants, and scanner context.
- `docs/production-readiness.md` — implemented foundation and release blockers.
- `docs/security/` — mandatory pre-production security test and sign-off gate.

The database schema is present to fix Slice 0 boundaries, but fixture mode intentionally does not require a running database. Copy `.env.example` only when working on a persistence adapter.
