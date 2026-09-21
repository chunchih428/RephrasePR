# Gemini task: Slice 2 GitHub and immutable-round UI

## Objective

Implement the user-visible GitHub connection, repository/PR selection, and immutable-round states using typed local fixtures. Do not depend on live GitHub, backend routes, or credentials.

## Exclusive ownership

- `src/components/github/**`
- `src/fixtures/github/**`
- `src/app/repositories/**`
- `src/app/[owner]/[repo]/pulls/page.tsx`
- `src/app/[owner]/[repo]/pulls/[number]/overview/page.tsx`
- CSS Modules colocated under the owned component paths
- Tests colocated under the owned paths
- Handoff: `docs/coordination/handoffs/gemini-s2-ui.md`

Do not edit API routes, server modules, `src/domain/**`, `src/app/globals.css`, dependencies, Prisma, root instructions, specs, or the Codex handoff.

## Deliverables

1. Build fixture-driven screens for disconnected, installation-required, loading, connected, empty-repository, PR-not-found, access-denied, rate-limited/degraded, and successful states.
2. Build repository and PR selection flows that clearly show fixture mode and never imply a GitHub mutation.
3. Build Review Round history UI showing current, historical, and stale states with Base/Head SHA identity.
4. Preserve existing verified Review Stack navigation and make stale/historical status unmistakable.
5. Use Primer components/tokens and scoped CSS Modules; do not expand global CSS.
6. Add keyboard, accessible-name, focus, responsive, empty, error, and state-transition component tests where the current test environment supports them. Record any missing browser-test dependency as an integration request rather than changing dependencies.

## Acceptance checks

- `npm run check`
- No request to GitHub or any external service occurs.
- No UI control claims to write, approve, merge, or modify the source repository.
- Current and historical rounds are simultaneously readable and visually distinct.
- Lost-access state renders no cached source, summaries, or discussions.

## Handoff format

Record commit SHA, changed paths, commands/results, fixture/view-model shapes, accessibility notes, screenshots if available, exact backend DTO assumptions, exact shared-file requests, and remaining risks. Commit the handoff with the implementation; do not merge or push `main`.
