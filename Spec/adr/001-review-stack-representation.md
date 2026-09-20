# ADR-001: Represent Review Stacks as Sequential Patches and Verified Trees

**Status:** Accepted

## Context

Review Stack must display commit-like sequential changes without rewriting the author's GitHub branch. The complete sequence must reproduce the original PR head exactly. A simple hunk grouping cannot always represent multiple conceptual stages that touch the same code, while permanent remote Git commits would pollute the repository.

## Decision

- Store each Reframed Commit as an ordered Git-compatible patch plus metadata.
- Apply patches sequentially from Base SHA in an isolated Git workspace.
- Record the resulting tree ID after each unit.
- Require the final tree ID to equal Original Head SHA's tree.
- The server may create unreachable local Git commit objects for tooling convenience, but publishes no remote refs.

## Consequences

- Reviewers get real sequential diffs and intermediate states.
- Same-line multi-stage changes can be represented.
- Binary and complex rename handling requires explicit validator support.
- Intermediate units need not build independently.
- Patch application and tree verification become a critical trusted component.

## Alternatives not selected

- **File/hunk groups only:** simpler, but not a real sequential history and cannot express intermediate changes reliably.
- **Remote review branches/PRs:** familiar Git objects but creates repository noise and additional lifecycle problems.
- **Full tree snapshot per unit:** easy to render but storage-heavy and less portable.

## Revisit when

Git-native storage materially simplifies interoperability without creating remote refs, or patch representation proves inadequate for common binary/submodule cases.
