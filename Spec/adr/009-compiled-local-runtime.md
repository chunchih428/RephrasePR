# ADR-009: Lightweight native Linux local runtime

Status: accepted for trusted local use; no production release authorization.

## Context

The owner prefers a lightweight architecture and easy installation on a personal
Linux machine without requiring container images. A development compiler is
unnecessary for daily use, but earlier fixture adapters equated optimized
`NODE_ENV=production` with the production deployment tier and disabled local tasks.
Default fixture installation also must not overwrite existing environment files
or run migrations against an operator's preexisting database.

## Decision

- Make Node.js 22 + Git the primary local path. Setup installs locked development
  tooling, generates the platform's Prisma client, and builds once. The foreground
  local command runs optimized Next on `127.0.0.1` with on-demand child workers.
  No database, Redis, queue service, container, or always-on worker is required for
  the fixture upload/task protocol.
- The dedicated launcher enables compiled fixture adapters only with explicit
  tier `local`, opt-in `REVIEW_STACK_LOCAL_ONLY=1`, and an HTTP loopback origin.
  It hardcodes the socket bind to `127.0.0.1` and refuses staging/production
  configuration instead of downgrading it. The opt-in is configuration, not a
  credential, and is never written into the example environment file.
- Raw `npm start` keeps the earlier disabled fixture behavior. Preview, staging,
  production, unknown tiers, and invalid origins cannot use the local opt-in.
  The production readiness proxy and repository authorization gates are unchanged.
- Fixture identity is trusted-local test identity, not GitHub authentication or
  multi-user/private-repository authorization. Local hosting must stay on loopback
  or an authenticated SSH tunnel. Hosted Gemini still requires explicit credentials,
  public-source consent, and the existing optional database persistence path.
- Setup creates private `.env.local` only when neither `.env.local` nor `.env`
  exists, and never migrates, seeds, provisions, or baselines a database.
- Keep optional container packaging for reproducibility/isolation tests. Ship
  Next standalone plus only missing worker dependencies/assets. Prisma CLI is a
  build/migration tool, not a web runtime dependency; migration tooling is separate.
  CI records image sizes and fails budgets of 384 MiB preview / 320 MiB production.

## Verification and tradeoffs

Unit tests cover compiled opt-in/default denial, all non-local tiers, origin
validation, and preservation of existing configuration. Native Linux CI runs the
setup install path, optimized app, actual fixture upload/Git worker, scoped task
issue/pull, and Chromium UI flow without Docker for the app. Disposable PostgreSQL
and Docker compatibility checks remain CI verification tools, not local fixture
requirements. Optional durable/public-PR workflows still need PostgreSQL; real
private/public production deployment remains blocked by the existing release gates.

This supersedes the NODE_ENV-only fixture-disable implementation note in the
Slice 2 design for the dedicated local launcher only. It does not change product
approval policy, add later slices, or weaken source authorization requirements.
