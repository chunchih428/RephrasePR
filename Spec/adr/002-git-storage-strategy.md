# ADR-002: Shared Bare Repository Cache with Ephemeral Worktrees

**Status:** Accepted

## Context

Validation and comparison need real Git objects for many jobs. Cloning a full repository for each task is slow and expensive, while sharing one writable working directory creates isolation and concurrency risks.

## Decision

- Maintain an authorized bare cache per repository security boundary.
- Fetch only required refs/objects through the GitHub integration boundary.
- Create a separate detached ephemeral worktree for each validation or comparison job.
- Disable hooks and unsafe Git configuration.
- Delete worktrees after completion and run a cleanup sweeper for abandoned jobs.
- Treat the cache as rebuildable, not authoritative.

## Consequences

- Jobs reuse Git objects without sharing writable state.
- Workers need repository-affinity or cache coordination at larger scale.
- Disk quotas and cleanup become operational requirements.
- Authorization remains outside filesystem path knowledge.

## Alternatives not selected

- **Clone per job:** strong isolation but poor latency and bandwidth use.
- **One shared normal checkout:** fast but unsafe under concurrency.
- **GitHub patch API only:** insufficient for exact tree verification and complex diffs.

## Revisit when

Deployment becomes fully serverless, repositories exceed practical local cache size, or a managed Git object service becomes necessary.
