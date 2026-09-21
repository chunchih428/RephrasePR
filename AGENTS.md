# Review Stack repository instructions

## Source of truth

- Read `Spec/README.md` before product work and follow its authority order.
- Implement `Spec/07-implementation-plan.md` one vertical slice at a time.
- Product and security invariants are gates, not suggestions.
- If specs conflict, stop at that feature and record the conflict before changing behavior.

## Current delivery state

- Slice 0 passed its gate in commit `9f68711`; Slice 1 and Slice 2 pass their local fixture/integration gates. Slice 3 has not begun.
- Keep the application runnable from local fixture data without GitHub or another external service.
- Do not implement human review mutations, agent task brokering, or later-slice behavior until its owning slice begins.
- Use Primer components and tokens before introducing a custom UI primitive.

## Parallel-agent coordination

- Slice 2 parallel work is complete; its lane and integration evidence is recorded under `docs/coordination/handoffs/`.
- Work only in the branch and worktree assigned by the active brief. Never let two agents edit the same checkout.
- Respect the file-ownership boundary in the brief. If another lane owns a required file, record the request in the handoff instead of editing it.
- Do not merge, rebase, cherry-pick, or push another lane. The integration lane owns cross-lane wiring and final merge order.
- Before handoff, commit only the assigned work, run the brief's checks, and write the required handoff file with commit SHA, checks, decisions, and unresolved items.

## Quality checks

- Run `npm run check` after behavior or dependency changes.
- Run `npm run security:check` after dependency, header, authorization, upload, storage, worker, or deployment changes.
- Before any production release, complete `docs/security/pre-production-security-test.md` against the exact release SHA and retain its evidence.
- Read `SECURITY.md` before security review. Treat an incomplete Codex Security scan as a release failure, not a pass.
- Keep domain data outside presentation components.
- Do not log source, patches, tokens, or private discussion content.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
