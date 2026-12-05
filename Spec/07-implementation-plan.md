# Review Stack — Implementation Plan

## 1. Delivery approach

Build vertical slices. Each slice must end with a runnable user-visible workflow, meaningful verification, and a short demo. Add detailed schema/API/component design only when beginning that slice.

### Deployment-first priority (2026-10-11)

The product owner requested that public deployment preparation take priority over
finishing the current Slice 4 feature work. Production adapters, dependency fixes,
reproducible Linux packaging, and operational/security release evidence may proceed
before additional review-routing features. This changes delivery priority, not the
security invariants or the release gates in Section 14. It does not authorize GitHub
write operations, later feature slices, hosted source egress, or publishing a local
development server. Unresolved review-policy/spec conflicts remain blocked at that
feature and must not be hidden by rewriting tests simply to obtain a green release.

Do not start GitHub write operations or staged PR creation while implementing the initial plan. A local-only hosted-agent experiment is allowed under ADR-004, but it remains disabled outside the local deployment tier and does not satisfy any production release gate.

## 2. Slice 0 — Repository and quality foundation

### Outcome

A runnable web application with Primer-based shell, local fixture infrastructure, database, object-storage adapter, and background job mechanism.

### Include

- Product routes and Primer theme shell.
- Fixture Git repository with a large one-commit PR scenario.
- Local environment and basic CI.
- Correlation IDs and safe structured logging.

### Gate

Application starts from documented commands and shows the fixture PR workspace without external services.

## 3. Slice 1 — Verified local Review Stack

**Implementation status:** Local fixture gate implemented and verified on 2026-09-21. Production traffic remains blocked by Section 14 and `docs/production-readiness.md`.

### Outcome

User uploads one `.reviewstack` bundle for the fixture PR and reviews its sequential commits in a GitHub-like UI.

### Include

- Minimal bundle schema and validator.
- Isolated sequential patch application.
- Final-tree identity verification.
- Review Round, Stack Revision, Reframed Commit, and artifact persistence.
- Review Stack list, file tree, diff, context panel, and Original Diff.
- High/low/uncertain labels.

### Gate

Valid bundle reconstructs the fixture Head tree and renders correctly. Invalid patch or tree mismatch never becomes reviewable and produces actionable diagnostics.

## 4. Slice 2 — GitHub connection and immutable rounds

### Outcome

User installs the GitHub App, opens a real PR, and sees one immutable Review Round per Head SHA.

### Include

- GitHub sign-in/App installation.
- Repository and PR import.
- Webhook synchronization and idempotency.
- Current/historical/stale UI.
- Authorization on source-bearing requests.

### Gate

New PR commit creates a new Review Round without altering the earlier one. Import and synchronization have no source-side effects.

## 5. Slice 3 — Agent-neutral task and CLI workflow

**Implementation status:** Local fixture, CLI, and provider-neutral interoperability gate implemented and verified on 2026-09-22. Production traffic remains blocked by Section 14, `docs/design/slice-3.md`, and `docs/production-readiness.md`.

### Outcome

A local Codex SKILL or another compatible agent can pull a task, generate a stack, validate it locally, and push the bundle.

### Include

- Minimal task/result JSON Schemas.
- Task issue/status/result API.
- CLI authentication, task pull, local validate, pack, and push.
- Reference SKILL.
- Multiple Stack Revisions for one SHA.
- Active Stack preview and selection.

### Gate

Two independent fixture producers use the same protocol and render identically after validation. Repeated push is idempotent.

## 6. Slice 4 — Review routing

### Outcome

High/uncertain commits require Senior action; low-level commits accept evidence from a user-selected Agent Check.

### Include

- Senior Review Mode.
- Human review events and scope progress.
- Agent profile selection and low-level check task/result.
- Passed/warning/failed/escalated UI.
- Human escalation and classification override with reason.

### Gate

Senior scope can complete independently, while the workspace remains incomplete until every Reframed Commit has an authorized human approval. Agent checks remain reference evidence: a pass never becomes human approval, and missing or adverse agent evidence never blocks an authorized approval. An empty stack is not ready.

## 7. Slice 5 — New SHA update and comparison

### Outcome

After a PR push, user updates the previous stack and reviews only meaningful changes.

### Include

- Update-existing-stack and regenerate-from-scratch tasks.
- Stack matching and comparison view.
- Added/removed/changed/dependency-affected/unchanged states.
- Safe review carryover with visible reason.

### Gate

Fixture update preserves clearly unchanged review, invalidates changed code, and marks uncertain mapping for re-review.

## 8. Slice 6 — Review Directions

### Outcome

Reviewer raises one coherent per-commit design concern with evidence across files, and the PR owner responds once.

### Include

- Direction creation drawer and thread.
- Severity and owner response states.
- File/line/symbol evidence.
- Notifications for actionable changes.
- New-round historical/superseded handling.

### Gate

One direction can span multiple files without creating duplicate discussion threads, and it remains bound to the reviewed SHA.

## 9. Slice 7 — Alternative Proposal

### Outcome

Reviewer or owner requests a proposal from a selected agent and views a clean Original Head to Proposal diff.

### Include

- Proposal task/result contract.
- Proposal validation and artifact storage.
- Proposal UI and patch export.
- Owner response integration.

### Gate

Proposal contains no synthetic-stack reconstruction noise and cannot alter the GitHub PR automatically.

## 10. Slice 8 — Staged PR Prototype

### Outcome

User visualizes how an oversized PR could become multiple ordered stages.

### Include

- Prototype task/result contract.
- Stage dependency and cumulative-diff view.
- Combined final-tree verification.
- Plan export.

### Gate

All stages reproduce Original Head tree, and no GitHub PR or source branch is created.

## 11. Cross-slice engineering rules

- Implement only schema/API detail required by the current slice.
- Use Primer components before custom UI.
- Every source-bearing operation passes repository authorization.
- Every background job is idempotent and bound to exact SHAs.
- Write meaningful tests for invariants and permission boundaries; avoid tests that merely mirror component implementation.
- Add an ADR only for a decision that constrains multiple future slices.

## 12. Required fixtures

- Infrastructure refactor plus representative and repeated call sites.
- One file split across multiple Reframed Commits.
- Rename/generated code mixed with behavior.
- Low-level deviation requiring escalation.
- New PR SHA changing only two semantic units.
- Review Direction spanning several files.
- Invalid bundle, patch failure, tree mismatch, unsafe archive, and lost-access cases.

## 13. Release definition

The first usable release comprises Slices 0–6. It allows real GitHub PR review through verified, hierarchical Review Stacks, external-agent checks, incremental re-review, and structured direction discussion. Alternative Proposal and Staged PR Prototype may ship afterward without changing the core model.

## 14. Production release gate

Completing functional slices does not by itself authorize production launch. Before the first public release and every subsequent release candidate:

- Run `npm run release:check` from a clean checkout of the exact release commit.
- Complete `docs/security/pre-production-security-test.md` in a production-equivalent staging environment.
- Archive scan coverage, findings, DAST/manual test evidence, backup/restore evidence, residual-risk approvals, release SHA, and artifact digest.
- Do not release with unresolved Critical or High findings or incomplete security coverage.
- Do not expose real private source until authentication, current repository authorization, upload quarantine, Git worker isolation, production storage/jobs, monitoring, and incident response gates pass.
- Do not enable hosted-agent source egress in staging or production until organization consent, provider retention review, production secret management, durable job execution, cost quotas, source-egress audit, and an updated threat model are complete.
