# Review Stack — System Architecture

## 1. Scope

This document defines runtime components, deployment boundaries, data flows, Git processing, asynchronous work, consistency, failure recovery, and scalability. Product behavior remains authoritative in `00-product-requirements.md`.

## 2. Architectural drivers

- Exact Git tree verification is a hard correctness boundary.
- Private source code requires repository-scoped authorization at every entry point.
- Review agents are externally selected and may run outside the platform.
- GitHub web requests must remain fast while clone, patch, comparison, and validation work runs asynchronously.
- Review Rounds and published Stack Revisions are immutable.
- New PR commits create new rounds and trigger semantic comparison without rewriting history.
- The first deployment should remain operable by a small team.

## 3. System context

```mermaid
flowchart LR
    REV["Reviewer"] --> WEB["Review Stack"]
    OWN["PR owner"] --> WEB
    GH["GitHub"] <--> WEB
    AG["User-selected review agent"] <--> WEB
    WEB --> MAIL["Notification provider"]
```

External systems:

- GitHub supplies identity, repository authorization, PR metadata, refs, and source content.
- Review agents consume scoped tasks and return data artifacts.
- Notification provider sends optional actionable notifications.

## 4. Container architecture

```mermaid
flowchart TD
    B["Browser"] --> FE["Web application"]
    GH["GitHub App + webhooks"] --> API["Application API"]
    FE --> API
    CLI["Review Stack CLI / SKILL"] --> API
    RA["Remote review agent"] --> API

    API --> DB["PostgreSQL"]
    API --> OBJ["Object storage"]
    API --> Q["Job queue"]
    API --> AUTH["GitHub authorization service"]

    Q --> GW["Git workers"]
    Q --> CW["Comparison workers"]
    Q --> NW["Notification workers"]

    GW --> RC["Bare repository cache"]
    GW --> TMP["Ephemeral worktrees"]
    GW --> OBJ
    CW --> DB
    CW --> OBJ
```

## 5. Deployable components

### 5.1 Web application

Responsibilities:

- Server-render or serve the Primer-based UI.
- Provide authenticated browser API access.
- Load PR workspace, rounds, stack metadata, reviews, and discussions.
- Stream or paginate diff data.
- Never perform clone or patch operations in the request process.

Recommended implementation: Next.js with TypeScript, using Primer React. Keep domain services behind explicit application interfaces so workers can reuse them without importing UI code.

### 5.2 Application API

Responsibilities:

- Authentication and repository authorization.
- Review Round and Stack Revision lifecycle.
- Agent task issuance and result ingestion.
- Human review and Review Direction commands.
- Idempotency and optimistic concurrency.
- Job scheduling.
- Signed, short-lived object upload/download references.

The initial release may colocate API routes with the web deployment, while keeping service modules independent.

### 5.3 GitHub integration service

Responsibilities:

- GitHub App installation lifecycle.
- OAuth/user identity mapping when needed.
- Webhook signature verification and durable event ingestion.
- PR metadata and ref synchronization.
- GitHub permission checks.
- Optional Check Run summary.

Webhook handlers acknowledge after durable persistence. Processing happens asynchronously and is idempotent by GitHub delivery ID.

### 5.4 Agent task broker

Responsibilities:

- Create capability-scoped tasks.
- Issue scoped, expiring task tokens.
- Produce task bundles.
- Accept API and bundle results.
- Record generator identity and protocol version.
- Schedule deterministic validation.

It does not run arbitrary uploaded agent code.

In local development, ADR-004 permits an optional first-party hosted Agent Profile. It runs as an isolated child worker, sends an exact public Base-to-Head diff to the selected provider, accepts only a schema-constrained semantic plan, builds patches deterministically from authoritative Git objects, and submits the result through the normal quarantine path. This local worker is not production job infrastructure.

### 5.5 Git workers

Responsibilities:

- Maintain authorized bare repository caches.
- Create per-job detached worktrees.
- Disable hooks and unsafe Git configuration.
- Apply sequential patches.
- Compute tree object IDs.
- Verify Base and Original Head availability.
- Produce per-commit tree and diff artifacts.
- Clean temporary workspaces.

Workers operate with network disabled after required Git objects are obtained, except for tightly scoped repository fetches handled through the integration credential boundary.

### 5.6 Comparison workers

Responsibilities:

- Compute structural and semantic fingerprints.
- Propose mappings between Reframed Commits.
- Compare code effects, metadata, and dependencies.
- Determine review carryover candidates.
- Never finalize an uncertain approval carryover without applying policy.

Initial matching should be deterministic where possible and consume an optional agent mapping as evidence rather than authority.

### 5.7 Notification workers

Responsibilities:

- Batch actionable notifications by Review Round.
- Publish optional GitHub Check summaries.
- Avoid sending raw source code in external notification channels.

## 6. Storage architecture

### PostgreSQL

Stores:

- GitHub identities and installation metadata.
- Repositories, PRs, Review Rounds, Stack Revisions.
- Reframed Commit metadata and dependencies.
- Human review, agent checks, directions, tasks, audit events.
- Artifact references and checksums.

### Object storage

Stores encrypted immutable artifacts:

- Task bundles.
- Uploaded `.reviewstack` archives after quarantine checks.
- Sequential patches.
- Manifest and agent-result JSON.
- Generated comparison reports.
- Proposal patches.

Objects use content checksum plus tenant/repository namespace. Authorization is enforced through the API; the bucket is not public.

### Bare repository cache

- One cache per installation/repository security boundary.
- Stores Git objects needed for authorized PRs.
- Not the authoritative metadata store.
- Can be rebuilt from GitHub.
- Never exposes a filesystem path to clients or agents.

### Ephemeral worktrees

- One per validation or comparison job.
- Created under a job-specific random directory.
- Removed after completion or timeout.
- No shared writable worktree across jobs.

## 7. Git object strategy

Use a shared bare clone plus job-specific detached worktrees. Details and rationale are recorded in ADR-002.

Validation algorithm:

1. Resolve authorized repository, Base SHA, and Original Head SHA.
2. Ensure both commits and required blobs exist in the bare cache.
3. Create detached worktree at Base SHA.
4. For each Reframed Commit in order:
   - Verify patch checksum.
   - Apply patch with hooks disabled.
   - Reject unexpected untracked or path-escaping output.
   - Write a Git tree without creating a remote ref.
   - Store tree ID and rendered diff artifact.
5. Compare final tree ID to `Original Head SHA^{tree}`.
6. Verify original Base-to-Head changed-path coverage.
7. Commit metadata and artifacts in one final database transaction.
8. Destroy the worktree.

The server need not create normal Git commit objects for every Reframed Commit, but it may create unreachable local commit objects when useful for diff generation. No remote ref is updated.

## 8. Key runtime sequences

### 8.1 GitHub PR update

```mermaid
sequenceDiagram
    participant GH as GitHub
    participant WH as Webhook service
    participant DB as PostgreSQL
    participant Q as Job queue
    participant SY as Sync worker

    GH->>WH: pull_request/synchronize
    WH->>DB: persist delivery id and payload reference
    WH-->>GH: 2xx acknowledgement
    WH->>Q: enqueue sync
    Q->>SY: process delivery
    SY->>GH: fetch PR and permission-safe metadata
    SY->>DB: create new Review Round if Head SHA changed
    SY->>DB: mark earlier round historical
```

### 8.2 Stack result ingestion

```mermaid
sequenceDiagram
    participant A as Agent or user
    participant API as Application API
    participant OBJ as Object storage
    participant Q as Job queue
    participant G as Git worker
    participant DB as PostgreSQL

    A->>API: create upload / submit result
    API->>DB: verify task, repository access, SHA binding
    API->>OBJ: quarantine result artifact
    API->>Q: enqueue validation
    Q->>G: validate bundle and patches
    G->>G: apply sequence and compare final tree
    G->>OBJ: store normalized patches and diffs
    G->>DB: publish verified draft or diagnostics
```

### 8.3 Human review command

1. API verifies current user repository access and Senior eligibility.
2. API verifies Stack Revision and Reframed Commit are immutable and addressable.
3. API validates expected row version/idempotency key.
4. API appends review event and updates derived current state transactionally.
5. Notification job is scheduled after commit.

### 8.4 New-round comparison

1. New Active Stack is selected.
2. Comparison job loads previous and current Active Stacks.
3. Deterministic fingerprints propose exact and near-exact matches.
4. Optional agent mapping is merged as evidence.
5. Policy marks units unchanged, changed, dependency-affected, metadata-only, removed, added, or unmatched.
6. Carryover candidates are written with explanation.
7. Current review state is derived; changed approvals are never preserved silently.

## 9. Consistency model

### Strongly consistent operations

- Stack activation.
- Human approval/check state mutation.
- Review Direction state transition.
- Task result claim and idempotency.
- Creation of one Review Round per PR/Base/Head tuple.

Use database transactions and unique constraints.

### Eventually consistent operations

- GitHub PR metadata refresh.
- Comparison generation.
- Check Run summaries.
- Notifications.
- Dashboard aggregate counters.

UI displays last-updated time and job state where delay matters.

## 10. Idempotency and concurrency

- GitHub webhooks: unique delivery ID.
- Agent result submissions: task ID plus result idempotency key.
- Bundle upload: content checksum plus task/round binding.
- Stack activation: expected current Active Stack version.
- Review actions: client idempotency key and expected state version.
- Direction state updates: optimistic version field.

If a newer PR Head arrives during validation, validation may complete for the bound historical round. It must not become the Active Stack for the newer round.

## 11. Failure handling

### GitHub unavailable

- Keep webhook events and sync jobs retryable.
- Do not infer permission from stale success beyond configured authorization cache TTL.
- Display degraded status and last successful sync.

### Git worker crash

- Job lease expires and may retry in a new worktree.
- Worktree cleanup sweeper removes abandoned directories.
- Publication occurs only after full validation, so partial results remain quarantined.

### Object storage failure

- Database does not mark artifacts ready until object checksum and finalization succeed.
- Retry idempotently using content-addressed keys.

### Invalid agent output

- Mark attempt invalid with stable diagnostic codes.
- Preserve task for repair until expiration.
- Never activate or partially publish invalid content.

### Comparison uncertainty

- Mark units unmatched or uncertain.
- Expire review state rather than risk incorrect carryover.

## 12. Authorization architecture

Every source-bearing request calls a central authorization service with:

- Current user.
- GitHub installation/repository.
- Requested operation.
- Cached GitHub membership result age.

Write-like application actions additionally check product roles such as Senior reviewer or stack activator. Full rules are in `06-security-and-permissions.md`.

## 13. Scalability plan

### Initial target

- Small-team deployment.
- Hundreds of repositories.
- Tens of concurrent validation/comparison jobs.
- PR diffs up to configured safe limits.

### Scale dimensions

- Stateless web/API replicas.
- Independently scalable Git and comparison workers.
- Repository-affinity routing to reduce redundant fetches.
- Object storage for large immutable artifacts.
- Diff artifact pagination and compression.
- Database indexes described in `04-data-model.md`.

Avoid premature service decomposition. Split a component into a separate service only when it needs independent scaling, stronger isolation, or a different failure boundary.

## 14. Observability

### Metrics

- GitHub webhook lag and failures.
- Stack validation duration and outcome by protocol version.
- Patch failure position.
- Repository cache hit rate and size.
- Worktree cleanup lag.
- Comparison duration and unmatched rate.
- Agent task completion and invalid-result rates.
- API latency/error rate.

### Logs

- Structured correlation IDs across task, job, round, and stack.
- Never log patch bodies, source lines, tokens, or private comments.
- Record stable error codes and artifact checksums.

### Traces

Trace API-to-job publication and worker validation without attaching source content.

## 15. Deployment environments

- Local development: fixture repositories and local object storage emulator.
- Test: isolated GitHub test organization or recorded metadata fixtures.
- Staging: separate GitHub App, database, bucket, encryption keys, and agent credentials.
- Production: private networking for database/storage, isolated workers, backups, and audit retention.

No environment shares GitHub App private keys or source artifacts.

## 16. Architecture acceptance gates

1. Web request processes never execute Git patches or repository commands.
2. A worker crash cannot publish a partially validated stack.
3. Two duplicate webhooks create one Review Round.
4. Two activation requests cannot both become the current Active Stack.
5. A validation job remains bound to its original SHA even if the PR advances.
6. Repository authorization is checked before generating signed artifact access.
7. Temporary worktrees are isolated and eventually removed after crashes.
8. An invalid result produces diagnostics without creating reviewable commits.
