# Codex task: Slice 2 backend and security boundary

## Objective

Implement a production-shaped, testable backend boundary for GitHub connection, read-only PR import, authorization, webhook synchronization, and immutable Review Rounds. Keep it runnable with deterministic fakes and no credentials.

## Exclusive ownership

- `src/server/github/**`
- `src/server/auth/**`
- `src/app/api/github/**`
- `src/app/api/webhooks/github/**`
- `schemas/github/**`
- `prisma/schema.prisma`
- `package.json` and `package-lock.json` only when a dependency is essential
- Tests colocated under the owned paths
- Handoff: `docs/coordination/handoffs/codex-s2-backend.md`

Do not edit UI components, non-API pages, `src/domain/**`, global CSS, root instructions, specs, or the Gemini handoff.

## Deliverables

1. Add the Slice 2 backend design detail required by code under the handoff's decision section; request integration-owned documentation changes rather than editing shared docs.
2. Define narrow ports for GitHub identity, installation/repository authorization, PR metadata/ref reads, webhook delivery persistence, and Review Round persistence.
3. Implement deterministic fixture adapters and services for:
   - deny-by-default current repository authorization;
   - read-only repository and PR import bound to exact Base and Head SHAs;
   - verified webhook signature input boundary;
   - delivery-ID idempotency;
   - one Review Round per PR/Base/Head tuple;
   - a new Head creating a new round without modifying the prior round.
4. Add API boundaries only where they can remain credential-free in fixture mode. No source-bearing response may bypass authorization.
5. Keep requested GitHub permissions read-only: metadata, contents, and pull requests. Do not add source-ref writes.
6. Add meaningful tests for lost access, replayed delivery, concurrent duplicate synchronization, head changes during processing, malformed signatures, and absence of outbound mutations.

## Acceptance checks

- `npm run check`
- `npm run security:check`
- Tests prove duplicate webhooks create one round.
- Tests prove a new Head preserves the older round byte-for-byte.
- Tests prove denied/unknown authorization yields no source or private metadata.
- Tests prove the adapter exposes no GitHub write operation.

## Handoff format

Record commit SHA, changed paths, commands/results, public interfaces for integration, migrations/dependencies, security decisions, exact shared-file requests, and remaining risks. Commit the handoff with the implementation; do not merge or push `main`.
