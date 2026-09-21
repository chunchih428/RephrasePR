# Integration task: Slice 2

## Preconditions

- Both lane handoffs exist and name a commit that passes lane checks.
- Primary checkout is clean.
- No lane reports an unresolved spec conflict or authorization ambiguity.

## Sequence

1. Review and merge `codex/slice2-backend`.
2. Review and merge `gemini/slice2-ui`.
3. Resolve only intentional adapter points; reject out-of-ownership changes back to the lane.
4. Add shared domain DTO mapping, API-to-view wiring, shared documentation, and any required route integration in a dedicated commit.
5. Threat-model the combined source-bearing request path.
6. Run functional, authorization, webhook replay/concurrency, immutable-round, source-leakage, and release checks.

## Gate

- A fixture representing a real GitHub App flow can import a PR read-only.
- A new PR Head creates one new Review Round.
- The earlier round remains immutable and readable while access remains authorized.
- Lost access blocks all source-bearing content.
- Import and synchronization expose no source-side mutation capability.
- `npm run release:check` passes.

Do not enable staging or production after this task. The separate production release checklist and security evidence remain mandatory.
