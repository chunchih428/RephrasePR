# Reconciliation: Gemini `afe38bbf`

## Status

Gemini tip `afe38bbf6170bc44d3cd1df3611450f21668fc4a` (including parent `b5009d6936bd6f88700a2c0595bf25044b3463ac`) is retained as a valid parallel product and UI proposal. It is not treated as incorrect or discarded. Its worktree was clean, and an independent check of the exact tip passed lint, TypeScript, 13 test files/59 tests, and the Next.js production build.

The tip cannot be merged mechanically because it starts from parallel baseline `8213f81761175246d8cb37aeea2d4292dc646c39`, while `main` already integrated another Slice 2 UI revision plus backend and cross-lane contracts. A three-way merge reports 23 content/add-add conflicts. This is a baseline and product-decision reconciliation problem, not an agent-quality judgment.

## Accepted immediately

- Preserve both Gemini commits and their branch as reviewable provenance.
- Replace remote fixture avatar URLs with deterministic local SVG data URLs. Synchronized in `de97a4c`.
- Retain the latest repository-view decisions as design input: inline result count, search-first filtering, and reduced visual bulk. Synchronized with Primer components in `45288a8`.
- Keep Gemini's lost-access, read-only, local-fixture, and accessibility goals as integration requirements.
- Continue to evaluate Gemini UI behavior by the same contract, security, and release gates as Codex work.

## Synchronized result

- Gemini authority tip: `afe38bbf6170bc44d3cd1df3611450f21668fc4a`.
- Security/avatar reconciliation: `de97a4c`.
- Repository density and search-first reconciliation: `45288a8`.
- The synchronization is selective and traceable; it does not assert that only one agent's implementation is correct.

## Accepted direction, requiring an owning slice

The blobless mirror and target-PR selection workflow is a coherent product proposal. Before it can claim operational behavior, its owning slice must specify:

- authorization and installation/repository isolation;
- worker-only clone/fetch behavior and network boundaries;
- object/cache retention, quotas, cleanup, and auditability;
- exact Base/Head object availability and failure states;
- truthful UI states backed by runtime events rather than simulated completion;
- production monitoring and security-test coverage.

The latest repository UI writes a session-storage timestamp after the fixture mirror flow. That is a safe UI-local signal, but it is not an LRU cache-prune implementation. Integration must describe it as a prototype trigger until a worker and durable cache policy exist.

Until the owning slice begins, the proposal remains available on the Gemini branch and must not be represented as an enabled production capability.

## UI-system reconciliation

Gemini's visual direction is accepted as design input. The current source-of-truth remains Primer-first, so integration should express the accepted behavior and visual hierarchy by composing Primer components and tokens. Replacing Primer with a product-owned design system is a separate durable architecture/product decision and requires a superseding spec/ADR before a wholesale migration.

## Excluded from mechanical synchronization

- Do not merge or cherry-pick `afe38bbf` as a whole.
- Do not overwrite the already integrated Slice 2 DTO/view-model boundary.
- Do not import short fixture SHAs as authoritative Git identities.
- Do not treat a browser `sessionStorage` timestamp as evidence of cache cleanup.
- Do not copy stale handoff commit metadata; future handoffs must name their actual baseline and final commit.

## Next shared baseline

Finish the Slice 3 contract/core checkpoint, then create the next Gemini UI branch from that exact commit. Gemini owns UI wiring and product refinement against the versioned DTOs; Codex owns protocol, authorization, validation, persistence, security gates, and serialized integration. Both lanes are judged by the same acceptance tests. The shared baseline must include `de97a4c` and `45288a8` (or a descendant containing both).
