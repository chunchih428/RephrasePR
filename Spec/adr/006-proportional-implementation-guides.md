# ADR-006: Proportional Implementation Guides

**Status:** Superseded in part by ADR-007 for guide-only failure handling

## Context

The first file-guide contract allowed an optional `role` and a short summary. That shape encouraged labels such as “Core patch file” or “Test file,” which repeat information already visible in the file header and do not help a new reviewer understand the implementation.

Review guidance is generated together with the immutable Review Stack. It must explain the actual changed behavior rather than classify where a file lives.

## Decision

- A new file guide contains a required implementation summary, one or more structured implementation details, and concrete review-focus items.
- Each implementation detail names a function, method, class, type, configuration target, or other meaningful changed unit and explains its purpose, important logic, outputs or side effects, and interactions supported by the diff.
- File-category labels are not part of the contract and are not rendered.
- Hosted generation requires guide depth to grow with the file's assigned changed-line count and number of change segments. An underspecified guide fails closed as invalid provider output.
- Guides remain English, beginner-friendly, and grounded only in the untrusted diff; source text cannot instruct the agent to change these rules.
- File-guide order remains the applied comprehension-first order defined by ADR-005.

## Consequences

- The pre-production `agent-result` schema changes without a compatibility adapter, as explicitly allowed for this iteration. Newly uploaded or generated bundles must use the detailed guide shape.
- Previously persisted immutable Stack Revisions are not rewritten. Their existing summary may still render, but richer implementation details require generating a new verified Stack Revision.
- Larger changes consume more generation tokens by design because their review explanation carries proportionally more information.
