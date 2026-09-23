# Review Stack — Data Model

## 1. Purpose

This document fixes the domain model and important integrity rules. Exact columns, indexes, and migrations should be designed when the owning vertical slice is implemented.

## 2. Domain model

```mermaid
erDiagram
    REPOSITORY ||--o{ PULL_REQUEST : contains
    PULL_REQUEST ||--o{ REVIEW_ROUND : versions
    REVIEW_ROUND ||--o{ STACK_REVISION : contains
    REVIEW_ROUND ||--o| ACTIVE_STACK : selects
    STACK_REVISION ||--o{ REFRAMED_COMMIT : orders
    REFRAMED_COMMIT ||--o{ REVIEW_RECORD : receives
    REFRAMED_COMMIT ||--o{ AGENT_CHECK : receives
    REFRAMED_COMMIT ||--o{ REVIEW_DIRECTION : discusses
    REVIEW_DIRECTION ||--o{ ALTERNATIVE_PROPOSAL : proposes
    AGENT_TASK ||--o{ AGENT_RESULT : returns
    STACK_REVISION ||--o{ STACK_COMPARISON : compares
```

## 3. Core entities

| Entity | Responsibility and identity |
| --- | --- |
| Repository | GitHub repository and installation authorization boundary |
| Pull Request | GitHub PR identity and latest synchronized state |
| Review Round | Immutable Base SHA and Original Head SHA pair |
| Stack Revision | Immutable generated organization of one Review Round |
| Active Stack | Mutable selection of one published Stack Revision per Review Round |
| Reframed Commit | Ordered synthetic commit with patch, hierarchy, risk, purpose, and dependencies |
| Review Record | Human review events and current state for one Reframed Commit |
| Agent Check | Separate low-level check result and evidence |
| Review Direction | Structured design concern and owner response thread |
| Alternative Proposal | Code proposal bound to exact Original Head SHA |
| Agent Task/Result | Agent-neutral work request, attempts, and validation outcome |
| Stack Comparison | Mapping and review effect between two Stack Revisions |
| Artifact | Encrypted bundle, patch, diff, report, or proposal stored outside relational rows |
| Audit Event | Security and decision history |
| Reviewer Reading State | Per-reviewer personal reading progress (e.g. `isViewed` check per Reframed Commit) |

## 4. Integrity rules

1. Only one Review Round exists for a PR/Base/Head tuple.
2. A published Stack Revision cannot be edited in place.
3. Only a verified, published Stack Revision may become Active.
4. Only one Active Stack exists for one Review Round.
5. Reframed Commit order is contiguous and dependencies stay inside one Stack Revision.
6. Applying all Reframed Commits produces the Review Round's Original Head tree.
7. Human approval and Agent Check are separate records and states.
8. Every review, direction, check, and proposal is bound to an exact Review Round or SHA.
9. A proposal diff starts from Original Head SHA, not from synthetic intermediate history.
10. Every source-bearing artifact belongs to one repository authorization boundary.
11. One PR corresponds to exactly one authoritative code mirror; collaborators may generate or upload multiple candidate Stack Revisions, but all reviewers share the same Active Stack representation.
12. Reviewer reading state (`Viewed`) is personal to each reviewer and does not mutate shared team approval records (`Review Record`).

## 5. Mutability

| Data | Rule |
| --- | --- |
| GitHub PR metadata | Synchronized and mutable |
| Review Round | Immutable |
| Published Stack Revision and commits | Immutable |
| Active Stack selection | Mutable with history and concurrency protection |
| Human review | Append review events; derive current state |
| Agent check | Immutable result; a newer check supersedes it |
| Review Direction | Mutable state with message and transition history |
| Artifact | Immutable by checksum; retention/deletion managed separately |

## 6. Cross-round comparison

A comparison maps old and new Reframed Commits and classifies them as added, removed, code changed, metadata changed, dependency affected, unchanged, or unmatched. It records whether review should be preserved, repeated, or treated as potentially affected, along with a user-visible reason.

Exact matching algorithms and storage shape should be decided during the comparison vertical slice. When matching is uncertain, review state expires safely.

## 7. Artifact storage

Keep large patches, bundles, rendered diffs, and task results in encrypted object storage or Git storage. Relational records store repository scope, checksum, media type, size, state, and opaque artifact reference.

Do not duplicate raw private source in logs, analytics, or audit payloads.

## 8. Implementation-time decisions

Codex should decide and document exact SQL schema, indexes, event/snapshot mechanics, split/merge matching, retention jobs, and large-diff partitioning when the relevant slice begins. Add an ADR only when a decision creates a long-lived constraint across several features.
