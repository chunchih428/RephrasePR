# Review Stack Spec Pack

This directory is the implementation source of truth for Review Stack. Each document owns one class of decisions so product behavior, UI behavior, and engineering design can evolve without becoming contradictory.

## Reading and execution order

| Order | Document | Owns |
| --- | --- | --- |
| 1 | `00-product-requirements.md` | Product goals, concepts, scope, invariants, and acceptance criteria |
| 2 | `01-user-flows.md` | End-to-end user journeys and state transitions |
| 3 | `02-ui-ux-spec.md` | Routes, screens, components, interaction rules, and UI states |
| 4 | `03-system-architecture.md` | Runtime components, deployment, data flows, Git processing, and failure boundaries |
| 5 | `04-data-model.md` | Persistent entities, constraints, lifecycle, and review carryover records |
| 6 | `05-api-and-agent-protocol.md` | REST API, schemas, bundles, CLI behavior, and agent interoperability |
| 7 | `06-security-and-permissions.md` | Authorization, isolation, secrets, uploads, audit, and retention |
| 8 | `07-implementation-plan.md` | Vertical slices, gates, fixtures, and delivery sequence |
| 9 | `adr/*` | Consequential architectural decisions and rejected alternatives |

## Authority rules

- Product behavior and scope are authoritative in `00-product-requirements.md`.
- Concrete user interaction is authoritative in `01-user-flows.md` and `02-ui-ux-spec.md`.
- Runtime and storage design is authoritative in `03-system-architecture.md` and `04-data-model.md`.
- Wire contracts are authoritative in `05-api-and-agent-protocol.md` and its future machine-readable schemas.
- Security rules override convenience behavior.
- ADRs explain why a long-lived technical choice was made. If implementation changes a recorded decision, add a superseding ADR.
- If documents conflict, stop implementation at the conflicting feature, record the conflict, and resolve the higher-level product intent before continuing.

## Non-negotiable implementation gates

1. Applying every Reframed Commit to Base SHA must produce a Git tree identical to Original Head SHA.
2. Review Stack generation and visualization must not mutate the GitHub PR or repository.
3. Published Review Rounds and Stack Revisions are immutable.
4. The application must remain agent-neutral.
5. High-level and uncertain changes require explicit senior review.
6. Low-level agent checks remain distinct from GitHub human approval.
7. A new PR head creates a new Review Round; it never rewrites the earlier round.

## Codex working rule

Implement `07-implementation-plan.md` one vertical slice at a time. Each slice must produce a runnable user-visible outcome and pass its specified gate before the next slice begins. Do not scaffold later phases at the cost of leaving the current slice incomplete.

## Progressive specification rule

This pack fixes product behavior, invariants, ownership boundaries, and the minimum interoperable contract. It intentionally does not freeze every database column, endpoint, library, or internal class before implementation begins.

At the start of each vertical slice, Codex should add only the implementation detail required for that slice: database migrations, OpenAPI/JSON Schema changes, component-level design, or a new ADR for a long-lived tradeoff. Routine implementation detail belongs in code and tests. Update the product spec only when behavior, scope, permissions, or an invariant changes.
