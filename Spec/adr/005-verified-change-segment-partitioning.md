# ADR-005: Verified Change-Segment Partitioning

**Status:** Accepted for the local hosted-agent workflow

## Context

ADR-004 initially constrained hosted generation to assigning each changed file to exactly one Rephrased Commit. That restriction conflicts with the product model and the required fixture in `07-implementation-plan.md`: one source file can contain several independently understandable semantic changes and therefore belong to several Rephrased Commits.

Allowing a model to write partial patches directly would weaken the existing trust boundary. Review Stack must still prove that the ordered patches reproduce the exact Original Head tree.

## Decision

- The trusted source worker divides the exact Base-to-Head diff into deterministic change segments at safe Git hunk boundaries.
- Each segment has a server-generated opaque ID, file path, source location, and addition/deletion counts.
- Gemini assigns every segment ID exactly once. It cannot invent source, patch text, paths, or segment IDs.
- A file may appear in any number of Rephrased Commits, while each commit contains at most one `fileGuide` for each distinct file it changes.
- The trusted worker builds each sequential patch from the assigned segments. For split text patches it removes stale blob-index metadata and preserves source order so Git can apply later segments after earlier same-file segments.
- The normal quarantine, patch-application, safe-index, and final-tree equality gates remain authoritative. A segment plan that cannot apply sequentially fails closed.
- While reviewing one Rephrased Commit, changes to the same file owned by other commits are context only. They use subdued yellow and blue diff colors, identify their owning commit, do not expose comment controls, and do not affect the selected commit's approval.

## Consequences

- Semantic review units are no longer constrained by file ownership.
- Same-file patches remain deterministic and source-derived.
- Git hunk boundaries are the minimum hosted segmentation unit for this iteration. External-agent bundles may provide finer sequential patches if they pass the same final-tree verification.
- A future syntax-aware segmenter may refine a large hunk without changing the provider contract, because the model consumes opaque segment IDs rather than constructing patches.
