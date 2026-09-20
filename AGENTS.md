# Review Stack repository instructions

## Source of truth

- Read `Spec/README.md` before product work and follow its authority order.
- Implement `Spec/07-implementation-plan.md` one vertical slice at a time.
- Product and security invariants are gates, not suggestions.
- If specs conflict, stop at that feature and record the conflict before changing behavior.

## Current delivery state

- Slice 0 is in progress. Keep the application runnable from local fixture data without GitHub or another external service.
- Do not implement bundle ingestion, patch application, GitHub synchronization, or review mutations until Slice 0 passes and Slice 1 begins.
- Use Primer components and tokens before introducing a custom UI primitive.

## Quality checks

- Run `npm run check` after behavior or dependency changes.
- Run `npm run security:check` after dependency, header, authorization, upload, storage, worker, or deployment changes.
- Before any production release, complete `docs/security/pre-production-security-test.md` against the exact release SHA and retain its evidence.
- Read `SECURITY.md` before security review. Treat an incomplete Codex Security scan as a release failure, not a pass.
- Keep domain data outside presentation components.
- Do not log source, patches, tokens, or private discussion content.
