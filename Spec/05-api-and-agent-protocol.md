# Review Stack — API and Agent Protocol

## 1. Purpose

This document fixes the minimum interoperable contract between Review Stack and user-selected agents. Exact endpoints and complete JSON Schemas should be added incrementally with the vertical slice that uses them.

## 2. Protocol principles

- Agent-neutral and capability-based.
- Bound to exact repository, PR, Base SHA, and Original Head SHA.
- Task and result formats are explicitly versioned.
- Agent output is untrusted data and independently validated.
- Retries are idempotent.
- Results contain structured evidence, not only prose.
- Uploaded content never instructs the server to execute commands.

## 3. Agent capabilities

```text
generate_stack
update_stack
check_low_level_commit
generate_alternative_proposal
prototype_staged_prs
```

An agent may implement any subset. The user selects the agent; the product filters by declared capability and always supports an own-agent flow.

## 4. Integration paths

1. CLI/SKILL pulls a task and pushes a result.
2. User downloads a task bundle and uploads a result bundle.
3. Registered remote agent accepts a scoped task and returns a result.
4. Optional first-party hosted Agent Profile executes the same task contract and submits the same result bundle.

All paths normalize into the same Task and Result records.

Provider credentials are server-side configuration, never task fields. Provider-specific execution metadata may appear in internal job state, but Stack publication remains provider-neutral and requires the same deterministic validation.

## 5. Common task envelope

Every task includes protocol version, task ID, capability, repository/PR identity, Base and Original Head SHAs, exact target, relevant review policy, optional prior Active Stack, output schema reference, and expiry.

Credentials are never embedded in the task. Local agents may already have repository access; remote source access requires a separate authorized integration.

## 6. Stack result

A generated or updated stack returns:

- Generator metadata and exact target SHAs.
- Stack title and summary.
- Ordered Reframed Commits.
- For each commit: title, purpose, ordering reason, review level, classification reason, risk, dependencies, patch reference/checksum, review questions, confidence, and assumptions.
- Warnings and continuity claims when updating a previous stack.

The server recomputes patch application and final tree regardless of any agent claim.

## 7. Low-level check result

Required content:

- Exact target commit and Stack Revision.
- Verdict: `passed`, `warning`, `failed`, or `escalated`.
- Checks performed and file/symbol evidence.
- Deviations from earlier approved patterns.
- Tool results when available.
- Confidence and unresolved assumptions.

The application renders this as `Agent checked`, never human approval.

## 8. Proposal and staged prototype results

An Alternative Proposal is bound to a Review Direction and Original Head SHA. It contains rationale, affected code, a patch relative to Original Head, validation evidence, assumptions, and claimed proposal tree.

A staged prototype contains stages, included Reframed Commits, dependencies, merge order, optional validation, and enough patch/tree data to prove that all stages reproduce Original Head SHA.

## 9. Portable bundle

The web UI accepts one `.reviewstack` archive:

```text
manifest.json
agent-result.json
commits/001.patch
commits/002.patch
...
```

It is versioned, uses repository-relative safe paths and patch checksums, and rejects executables, symlinks, nested archives, absolute paths, traversal, unexpected members, and excessive expansion.

## 10. CLI minimum behavior

The CLI must support login, task creation/retrieval, offline local validation, one-file packaging, idempotent result push, task status, JSON output, and stable error codes. Command names remain provisional until the first CLI slice.

## 11. API resource groups

The API needs resources for GitHub PR import, Review Rounds, Stack Revisions, activation, diffs, human review, Agent Tasks and Checks, Review Directions, proposals, comparisons, and staged prototypes.

Define exact REST routes in OpenAPI when each vertical slice begins. Use repository authorization, idempotency keys, optimistic concurrency for mutable aggregates, opaque pagination, and stable problem codes.

## 12. Versioning and errors

- Protocol uses `major.minor`.
- Major changes are incompatible; minor changes are additive.
- Task selects a supported version.
- Unsupported major versions fail before processing.

Stable error categories cover access, expiry, protocol, unsafe bundle, schema, SHA binding, patch checksum/application, final tree, hunk coverage, dependency cycle, validation state, and concurrent activation.

## 13. Reference SKILL

Provide one reference SKILL that teaches an agent to inspect exact SHAs, create high-to-low sequential patches, classify units, validate final-tree identity locally, repair failures, pack the bundle, and push the result.

The SKILL must never direct an agent to rewrite the PR branch, force-push, or create GitHub PRs.

## 14. Implementation-time decisions

At the start of each vertical slice, Codex may add only the required OpenAPI paths, JSON Schema fields, CLI flags, error codes, and upload limits. Do not predefine unused fields or a generalized plugin system.
