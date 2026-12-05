# Slice 4 design — review routing

## Review-policy reconciliation (2026-12-05)

Product requirements Section 11.3 and UI specification Section 9 distinguish
reference-only Agent review from authoritative Approval on every unit. They take
precedence over the earlier slice-local rule that an agent pass could complete
low-level work. Section 13.3 and AC-10 also retain an independent Senior scope.
The implementation therefore tracks total human approval separately from the
Senior subset and agent evidence. Overall readiness requires human approval on
every unit of a non-empty stack. Existing actor authorization and routing-version
checks still apply; this reconciliation grants no new permissions. An approved
unit retains adverse immutable evidence but has no outstanding approval attention.
The legacy PR-summary DTO fields named `seniorApproved`/`seniorTotal` back the UI's
Approval label and remain total-human-approval counts for compatibility; domain
Senior counts remain separate. No later-slice feature is enabled.

## Outcome and boundary

Slice 4 makes review routing truthful and actionable for an exact, verified Active Stack. High and uncertain Reframed Commits require an attributable Senior decision. Low Reframed Commits accept an immutable check from an explicitly selected compatible agent. Human decisions, agent checks, and GitHub approval remain separate concepts.

Every read or mutation is bound through this immutable chain:

`Repository -> Pull Request -> Review Round (Base SHA, Original Head SHA) -> Active Stack Revision -> Reframed Commit`

Slice 4 does not update a GitHub review, PR, branch, or ref. It does not implement new-SHA carryover, Review Direction threads, proposals, or staged PRs.

## Current implementation checkpoint

Implemented in the local, production-disabled fixture boundary:

- Review-routing domain invariants, effective classification, evidence supersession, independent progress, and explicit agent-selection rules.
- Exact-target Senior human-review command with fresh repository authorization, assigned-Senior authorization, Active/verified Stack checks, historical-SHA acknowledgement, idempotency, optimistic concurrency, safe audit metadata, and outbox recording.
- Senior-mode UI filtering and truthful separation of Senior completion from overall readiness.
- Versioned Slice 4 schemas. The OpenAPI document marks the implemented fixture operation separately from planned operations.
- Production persistence shape in Prisma schema only.

Not yet implemented, and therefore not claimed as a Slice 4 gate pass:

- A database migration and production persistence adapter.
- Classification-override service/API/UI.
- Capability-specific low-level Agent Check task issuance, result ingestion, and check-result UI.
- Workspace routing read API and authenticated browser mutation wiring.
- Human escalation resolution, pending the recorded product/security decision below.

## Slice-local decisions

1. Published `StackRevision` and `ReframedCommit` rows remain immutable. Human review events, agent checks, and classification overrides are separate append-only records. Derived current state is replaceable only through an atomic, version-checked transition.
2. Senior scope is a filter over the same source of truth. It includes high, uncertain, high-risk, and agent-escalated units. A low/high-risk unit remains agent-routed unless an override changes its effective classification or its check escalates it.
3. A Senior decision records `approved` or `changes_requested`. In Slice 4, `changes_requested` requires a plain-text reason and does not create a Review Direction thread; structured cross-file discussion remains Slice 6.
4. The latest classification override determines effective routing. A route change never deletes prior evidence. Newly required work must be completed under the new route; evidence from the previous route remains audit history but does not satisfy the new route.
5. Fixture policy assigns one configured Senior per review scope. The service authorizes that actor explicitly; no quorum semantics are inferred. Multi-Senior quorum remains a future policy decision.
6. No agent is silently selected. A configured repository default may be sorted first, but the user still initiates the check. `Use my own agent` is always available.
7. Agent Check results are immutable. A newer valid result supersedes an earlier result without deleting it. `passed` contributes only to Agent progress and is labelled `Agent checked`, never `Approved`; every unit still requires authorized human approval.
8. `warning`, `failed`, and `escalated` create human attention until an authorized human approval. Evidence remains immutable. Slice 4 will not add a separate terminal “human handled” mutation until its actor permission, event type, and completion semantics are specified.
9. Notifications are represented by a durable domain/outbox event after a successful transaction. External delivery is not implemented in this slice.

## Recorded specification gaps

The following features stop at their defined boundary rather than guessing behavior:

- The earlier escalation-completion ambiguity is resolved by the existing authorized exact-target human approval: it completes human work while retaining reference evidence. No new escalation-role or separate resolution event is introduced.
- Review Direction creation belongs to Slice 6 even though Slice 4 UI names “Request direction change.” Slice 4 records only a `changes_requested` review event and reason.
- Per-user review state is required, but quorum and conflicting decisions across multiple Seniors are unspecified. The fixture implementation uses one explicitly assigned Senior and the persistence model remains per actor so a later policy does not require rewriting history.
- Classification override carryover is unspecified. The conservative policy is that newly required work must be completed after the override; previous evidence remains visible but does not complete the new route.

These gaps do not block the non-conflicting Slice 4 foundation. They block only the unresolved actions named above.

## Domain state

### Human review

- Initial: `pending`
- `pending -> in_review`
- `pending | in_review | changes_requested -> approved`
- `pending | in_review | approved -> changes_requested`
- Reopen appends a new event and returns to `in_review`.

Only an assigned/configured Senior may approve high or uncertain units or override classification. Every command carries an idempotency key and expected state version.

### Agent Check

- No current result: `not_run` or a task may be `running`
- Current immutable result: `passed | warning | failed | escalated`
- A newer result points to the result it supersedes.
- Warning, failure, and escalation derive a human attention item.

### Progress

Progress is derived independently:

- Human: approved / all units; an empty stack is not complete.
- Senior: approved / units included by the Senior filter (high, uncertain, high-risk, and escalated).
- Agent: passed / required low units.
- Human escalation: outstanding attention count.
- Overall ready: all units have current authorized human approval; Agent evidence is non-blocking.

Senior completion text is exactly `Senior scope complete`; it never claims the PR is approved.

## Service and persistence boundary

The production persistence shape needs:

- `HumanReviewEvent`: append-only actor/action/reason/exact target/idempotency metadata.
- `HumanReviewState`: per actor and commit derived state plus optimistic version.
- `ClassificationOverride`: append-only from/to/reason/Senior actor/exact target.
- `AgentProfile` and repository default association.
- `AgentTask` capability `CHECK_LOW_LEVEL_COMMIT`, exact commit/stack/round/SHA binding, short-lived scoped token.
- `AgentCheck`: immutable verdict, evidence/check summaries/tool results/confidence/assumptions, optional superseded record.
- `AuditEvent`: safe actor/resource identifiers and checksums only; never source, patches, credentials, or private discussion bodies.
- `OutboxEvent`: transactionally recorded actionable transitions; delivery deferred.

Large or raw agent artifacts remain encrypted object-store objects; relational rows contain validated summaries, references, and checksums.

## Security and failure rules

- Authenticate and re-check current repository access for every source-bearing read and every mutation; inability to confirm access denies the request.
- Resolve the complete target chain server-side. Client repository names, SHAs, profile IDs, and role claims are not authority.
- A reviewer/collaborator may initiate a low-level check. Only the assigned/configured Senior may approve or override; an override requires a non-empty reason.
- Historical rounds reject new decisions unless the request explicitly acknowledges the exact historical SHA. Such a decision never affects the current round.
- Same idempotency key and same canonical request returns the original outcome. Same key with a different request is a conflict.
- Stale `expectedVersion` is a conflict and produces no event, audit row, or outbox row.
- Agent result input is untrusted data: validate protocol/schema/exact binding, sanitize rendered Markdown, and never execute a supplied command.
- Logs, analytics, audit metadata, and errors contain no source, patch, token, raw evidence, or private discussion content.

## Gate tests

- Every unit requires authorized human approval; high/uncertain retain Senior authorization, and low accepts optional Agent evidence.
- Senior filter includes high, uncertain, high-risk, and escalated units without changing their underlying route.
- Senior scope can complete while overall readiness remains false because of pending low-level or escalated work.
- Agent `passed` renders `Agent checked` and never creates human approval.
- All four Agent Check verdicts validate; warning/failed/escalated create attention until human approval without preventing that approval.
- Compatible profile filtering works; own-agent is always available; no default means no silent selection.
- Authorized Senior succeeds; other reviewers cannot approve or override; override without reason fails.
- Repository access loss and cross-repository identifiers fail closed without leaking cached source.
- Historical decisions require exact-SHA acknowledgement and remain isolated from the current round.
- Idempotent replay creates one event/check/audit; conflicting replay and stale version create none.
- A newer Agent Check supersedes rather than mutates or deletes the earlier result.
- Published Stack Revision and Reframed Commit classification remain unchanged after an override.
- `npm run check` and `npm run security:check` pass before the Slice 4 gate is claimed.
