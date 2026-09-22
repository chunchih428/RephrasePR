# Slice 3: agent-neutral task and CLI contract

## Scope and outcome

Slice 3 adds one capability only: `generate_stack`. It defines the contract through which a local CLI/SKILL, a user-uploaded result, or a registered remote producer receives an exact-SHA task and submits the same portable result format. Update tasks, low-level checks, alternative proposals, staged-PR prototypes, and server-hosted agent execution remain out of scope.

This document defines the contract and persistence target. It does not by itself enable production traffic or claim that the task broker, CLI, durable queue, object store, or authorization adapters are implemented.

The gate is provider neutrality: two independent fixture producers receive equivalent canonical task documents, emit ZIP `.reviewstack` bundles, and pass through the same quarantine, schema validation, Git validation, normalization, persistence, and rendering path. There is no provider-specific parser or UI model.

## Canonical task

`schemas/agent/v1/task.schema.json` is the canonical credential-free task document. It binds all work to:

- protocol version and opaque task ID;
- capability `generate_stack`;
- repository owner/name and pull-request number;
- immutable Review Round ID;
- exact Base SHA and Original Head SHA;
- versioned classification-policy reference;
- task, result, and manifest schema references; and
- an absolute expiry timestamp.

Authentication is transport state, never task data. A local user session or short-lived single-task bearer may authorize pull and push, but no token, cookie, GitHub installation token, private key, signed artifact URL, or remote-agent credential may appear in `task.json`. Persistence stores only a one-way task-token digest.

The task bundle is a ZIP containing canonical `task.json`. It contains no source bytes by default, no executable, and no nested archive. A local producer reads repository objects through its own authorized checkout. Any future source delivery requires a separately authorized, short-lived artifact grant and a new threat-model review.

## Result and normalization

The result transport is `application/zip`; the filename convention is `.reviewstack`. ZIP is the authoritative archive format for this slice. Its members remain those specified by the existing Review Stack schemas: `manifest.json`, `agent-result.json`, and sequential `commits/NNN.patch` files.

Protocol 1.0 existing bundles remain readable. The result schema therefore adds the exact `target` and warnings as optional fields, and the manifest adds optional `reviewRoundId`. New Slice 3 producers should emit them. Regardless of their presence, the server derives the authoritative binding from the task plus manifest and rejects any repository, PR, round, Base SHA, Head SHA, or task-ID mismatch.

Every Reframed Commit has no more than three focused `reviewQuestions`. `schemas/reviewstack/v1/agent-result.schema.json` is authoritative for this maximum. The relational array is checked before publication because Prisma/PostgreSQL does not express this array-length invariant in the current schema.

The result path is provider-independent:

```text
producer -> authenticated ZIP submission -> quarantine -> archive/schema checks
         -> exact task/SHA binding -> isolated sequential patch validation
         -> final-tree identity -> canonical normalized model -> immutable published draft
         -> shared Stack Revision renderer
```

An agent assertion is evidence only. The server recomputes patch checksums, applies patches from Base in order, and compares the final Git tree with Original Head.

## Task and attempt lifecycle

Task states are `open`, `processing`, `succeeded`, `expired`, and `revoked`. Result attempt states are `quarantined`, `validating`, `verified`, and `invalid`.

An invalid attempt does not invalidate or close its task. Until expiry or revocation, the producer may repair the output and submit another result using a new idempotency key. Attempt records and safe machine-readable diagnostics are immutable history. Replaying the same task/idempotency key and identical bytes returns the original attempt; reusing the key with different bytes is a conflict.

Exactly one successful Stack Revision may be published for a task. The database enforces the one-to-one `AgentTask -> StackRevision` relation. Once an attempt verifies and publication commits, the task becomes `succeeded`; a different subsequent result is rejected, while an exact idempotent replay returns the prior response.

In Slice 3, `verified` means an immutable, server-validated, published draft Stack Revision. It is previewable and listable but is not automatically Active. Quarantined, validating, or invalid attempts are never rendered as review-ready revisions. “Published draft” describes selection state, not mutability: its metadata, normalized commits, and artifacts cannot be edited in place.

## API and concurrency semantics

`schemas/agent/v1/openapi.json` defines:

- create task: `POST /api/rounds/{roundId}/agent-tasks`;
- task status: `GET /api/agent-tasks/{taskId}`;
- task pull: `GET /api/agent-tasks/{taskId}/bundle`;
- result push: `POST /api/agent-tasks/{taskId}/results`;
- revision list: `GET /api/rounds/{roundId}/stack-revisions`; and
- activation: `POST /api/rounds/{roundId}/active-stack`.

Every operation is authenticated and scoped to current repository authorization or to a valid single-task token. Source-bearing user requests re-check repository access. Shared identifiers do not grant access. Responses are non-cacheable.

Task creation, result submission, and activation require `Idempotency-Key`. The server binds a key to the authenticated principal/task or round, normalized request, and content digest. A conflicting reuse never substitutes new input.

Activation is a strongly consistent compare-and-swap transaction. `expectedVersion` and `If-Match` identify the current Active Stack version (`0` when absent). The transaction verifies that the target revision belongs to the round and is verified/published, updates the selection, increments its version, and appends `StackActivationEvent`. A stale expected version changes nothing and returns `ACTIVATION_CONFLICT`. Revision listing uses opaque cursors.

## Persistence model

- `AgentTask` stores the exact repository/PR/round/SHA binding, policy and schema refs, lifecycle, expiry, issuer, token digest, and the task-creation idempotency key plus normalized request digest. The database scopes creation keys to issuer and Review Round so a replay can return the original task while conflicting input is rejected.
- `AgentResultAttempt` stores each immutable submission identity, idempotency key, ZIP digest, quarantine/validation state, safe diagnostics, and artifact/validation relations.
- `StackRevision.taskId` is a nullable unique foreign key: it preserves Slice 1 uploads that predate Agent Tasks while enforcing at most one published revision per task whenever a task owns the revision.
- `StackActivationEvent` records every successful selection, previous and selected revision IDs, actor, expected and resulting versions, and idempotency key.
- `ActiveStack.version` remains the current compare-and-swap value; activation events are append-only audit history.

Application transactions must also verify that the task repository and PR contain the referenced immutable Review Round, that its SHAs equal the task snapshots, and that result artifacts stay in the same repository authorization boundary.

## Threat model

| Threat | Boundary and required control |
| --- | --- |
| Stolen or replayed task credential | Use high-entropy, short-lived, capability/repository/single-task tokens; store only a digest; compare safely; expire and revoke; never log or serialize tokens into task ZIPs. |
| IDOR across task, round, result, or revision IDs | Authorize from the resolved repository before returning metadata or source; task tokens resolve exactly one task; fail closed without existence details. |
| Task substitution or stale-SHA output | Bind task, manifest, result, artifact, and Git validation to exact repository/PR/round/Base/Head; reject every mismatch before publication. |
| Malicious ZIP or decompression denial of service | Quarantine first; bound compressed/expanded bytes, members, depth, names, and time; reject traversal, links, devices, executables, nested archives, duplicates, and unexpected members. |
| Agent-controlled command execution | Treat all fields as data; never execute uploaded commands/scripts or repository tests in stack validation; isolate Git with hooks/config/network disabled and resource quotas. |
| False validation or tree claims | Independently hash members, apply sequential patches, validate dependency/order/hunk coverage, and compute final-tree identity. |
| Idempotency collision or result overwrite | Bind keys to normalized request and content digest; preserve attempt history; unique constraints prevent a second successful revision. |
| Concurrent Active Stack selection | Compare-and-swap the version in one database transaction and append one uniquely versioned activation event. |
| Private source leakage | No-store responses; sanitized diagnostics; no source/patch/token in logs, analytics, audit payloads, task document, or status response. |
| Provider-specific bypass | All producers use the same schemas, quarantine limits, validator, normalized model, and renderer. No producer identity changes trust or validation policy. |

## Production blockers

Slice 3 is not production-ready until all of the following exist and have evidence:

- production identity/session and fresh repository authorization adapters;
- cryptographically secure task-token issuance, digest verification, expiry, revocation, and rotation behavior;
- transactional PostgreSQL persistence and migrations for tasks, attempts, one-success publication, and activation compare-and-swap;
- private encrypted object storage with quarantine/finalization, repository namespaces, retention, and deletion;
- durable validation queue plus isolated non-privileged Git workers with network and resource controls;
- server-side archive limits, request/attempt/rate/concurrency quotas, and hostile ZIP testing;
- CLI credential storage appropriate to each operating system, secure login/logout, stable JSON errors, and safe local file permissions;
- append-only, redacted audit events for issuance, result identity, publication, and activation;
- monitoring and alerts for validation backlogs, repeated invalid results, auth failures, token abuse, and cleanup failures; and
- completion of the exact-release pre-production security checklist, complete Codex Security coverage, authenticated DAST, backup/restore proof, and independent penetration testing.

Staging and production remain fail closed until these blockers and all earlier-slice release blockers pass.
