# Review Stack — Product Requirements

**Status:** Approved product direction, implementation-ready v1
**Audience:** Codex and engineers implementing the application
**Primary use case:** Make large GitHub pull requests easier to review by reorganizing their unchanged final code into hierarchical, sequential review commits.

## 1. Product summary

Review Stack is a GitHub-connected code review application. For every selected pull request head SHA, an external review agent reorganizes the PR changes into a sequence of synthetic commits called a **Review Stack**.

The synthetic commits change only how the PR is reviewed. Applying them in order to the PR base must produce exactly the same Git tree as the original PR head. Nothing is pushed to the source repository merely to create or display a Review Stack.

The stack is ordered from high-level decisions to low-level implementation work. Senior reviewers explicitly approve high-level or uncertain commits. Low-level commits are checked by an agent chosen by the user. The application provides the integration contract and visualization but does not prescribe which agent, model, or SKILL performs the work.

When a reviewer disagrees with a direction, they can open a structured discussion on the relevant synthetic commit and optionally attach a concrete alternative proposal. The PR owner retains control over whether and how to modify the original PR.

## 2. Problems being solved

### 2.1 Large, poorly structured PRs

A PR may contain many files and only one large commit. Reviewers must reconstruct the architecture, dependencies, representative use case, repeated migrations, and exceptions by reading the entire raw diff.

Review Stack gives the reviewer a deliberate reading order:

1. Architecture and responsibility boundaries.
2. Shared infrastructure and interfaces.
3. One representative end-to-end use case.
4. Exceptional or risky cases.
5. Repetitive applications of an established pattern.
6. Mechanical changes, generated code, and documentation.

### 2.2 Directional disagreements are difficult to communicate

Scattered inline comments often describe symptoms without communicating the central concern. Rewriting the author's implementation directly is intrusive and hides the design discussion.

Review Stack attaches a **Review Direction** to a coherent synthetic commit. It records the concern, impact, desired outcome, evidence, and optional prototype. This lets the reviewer present a complete idea while preserving the author's decision and implementation ownership.

### 2.3 Re-review after a new push is expensive

GitHub shows raw changes between pushes, but reviewers still need to determine which earlier design decisions were affected.

Review Stack creates an immutable review round for each PR head SHA and compares Review Stacks semantically. Reviewers can focus on added, modified, removed, or dependency-affected units.

## 3. Goals

- Connect to a GitHub repository and its PRs with minimal setup.
- Allow any compatible local or remote agent to generate, check, update, or propose a Review Stack.
- Accept generated stacks through an API, CLI, or one-file upload.
- Render a familiar GitHub-style commit, file, and diff review experience.
- Maintain an immutable relationship between a PR head SHA and each Review Stack version.
- Support multiple Review Stacks for the same SHA and one explicitly selected Active Stack.
- Order review units from high-level to low-level work.
- Route high-level and uncertain work to senior reviewers.
- Route low-level work to a user-selected review agent.
- Compare Review Stacks across PR head SHAs.
- Support structured per-commit reviewer and author discussion.
- Keep the original PR as the authoritative merge object.
- Avoid creating extra GitHub PRs merely to visualize a different review structure.
- Optionally prototype how an oversized PR could be split into staged PRs.

## 4. Non-goals for the initial release

- Replacing GitHub as the system that approves or merges PRs.
- Automatically pushing changes to the PR owner's branch.
- Requiring the application to host or choose an AI model.
- Requiring every synthetic commit to build or pass tests independently.
- Mirroring every GitHub comment into the application.
- Supporting GitLab or Bitbucket in the first release.
- Training a custom model.
- Creating real staged PRs during the prototype phase.

## 5. Core terminology

| Term | Definition |
| --- | --- |
| Base SHA | Git commit used as the base of the imported PR version. |
| Original Head SHA | Exact PR head commit being reviewed. |
| Review Round | Immutable application record for one Base SHA and Original Head SHA pair. |
| Reframed Commit | One synthetic sequential commit used for review. It is never pushed merely for visualization. |
| Review Stack | Ordered set of Reframed Commits for a Review Round. |
| Active Stack | Review Stack chosen as the current team review representation for a Review Round. |
| Stack Revision | A regenerated or updated Review Stack for the same PR head SHA. |
| Review Level | `high`, `low`, or `uncertain`, used to route review responsibility. |
| Review Direction | Structured discussion about the desired direction of one Reframed Commit. |
| Alternative Proposal | Optional concrete code proposal attached to a Review Direction. |
| Review Agent | Any user-selected agent or SKILL that implements the integration contract. |
| Staged PR Prototype | Non-published plan showing how a large PR could be divided into multiple merge stages. |

## 6. Non-negotiable invariants

### 6.1 Exact final-tree identity

For every valid Review Stack:

```text
tree(apply(Reframed Commit 1 ... N, Base SHA))
  == tree(Original Head SHA)
```

The server must verify this mechanically. An agent assertion is insufficient.

### 6.2 No hidden code changes

A Review Stack may introduce intermediate tree states to explain the change sequentially, but its final tree must be identical to Original Head SHA. Any reviewer-authored code change belongs to an Alternative Proposal and must never alter the original Review Stack.

### 6.3 Immutable review rounds and published stacks

A Review Round is bound to exact SHAs. A published Stack Revision is immutable. Updating or regenerating produces another revision; it never overwrites history.

### 6.4 No remote source side effects during review

Importing a PR, generating or uploading a stack, reviewing it, and creating a proposal must not update Git refs, source files, GitHub reviews, or GitHub PRs.

### 6.5 Agent-neutral validation

All agent outputs use the same schemas and deterministic validation regardless of provider, model, prompt, or execution environment.

## 7. Roles and responsibility

### 7.1 Senior reviewer

- Reviews and checks high-level and uncertain Reframed Commits.
- May override an automated classification.
- May create Review Directions and Alternative Proposals.
- Completes a senior review scope without claiming the whole PR is reviewed.

### 7.2 General or domain reviewer

- Reviews assigned domain-specific commits.
- May review low-level exceptions escalated by an agent.
- Participates in Review Direction discussions.

### 7.3 PR owner

- Reads and responds to Review Directions.
- May accept a direction, implement it independently, apply a proposal, partially agree, or reject it with a reason.
- Continues to own the GitHub PR branch.

### 7.4 Review agent

- May generate or update a Review Stack.
- May check low-level commits.
- May generate an Alternative Proposal or Staged PR Prototype when requested.
- Reports evidence, uncertainty, and validation results through the standard contract.

## 8. Product information architecture

Each connected GitHub PR has one application workspace with these top-level views.

### 8.1 Overview

- GitHub PR title, author, base branch, current head SHA, and status.
- Available Review Rounds.
- Active Stack for the selected round.
- High-level review progress.
- Agent-check progress.
- Open blocking Review Directions.
- Stale-version warning when GitHub has a newer head SHA.

### 8.2 Original Diff

- Complete `Base SHA -> Original Head SHA` diff.
- File tree and familiar unified/split diff modes.
- Permanent escape hatch to verify that the Review Stack did not hide changes.

### 8.3 Review Stack

- Ordered Reframed Commit list.
- Review level, risk, dependencies, reviewer responsibility, and status.
- Purpose and no more than three focused review questions per commit.
- File tree and diff for the selected commit.
- Full code expansion even when repetitive changes are summarized.
- Senior Review Mode showing high-level, uncertain, escalated, and high-risk units.

### 8.4 Changes Since Previous Round

- Added, removed, changed, unchanged, and dependency-affected Reframed Commits.
- Stack-to-stack semantic comparison.
- Per-unit code diff between two rounds.
- Filters that hide unchanged, already-valid review units.

### 8.5 Review Directions

- Structured per-commit concerns.
- Author and reviewer discussion.
- Blocking and resolution state.
- Optional Alternative Proposal and validation results.

### 8.6 Staged PR Prototype

- Suggested PR stages and merge order.
- Reframed Commits included in each stage.
- Dependencies and possible parallel review.
- Per-stage build/test status when evaluated.
- Proof that all stages together equal the original PR head.

## 9. GitHub integration

### 9.1 Installation

Use a GitHub App with repository-scoped installation. Initial permissions:

- Metadata: read.
- Contents: read.
- Pull requests: read.
- Checks: optional write, used only for a workspace deep link and summary.

The application must not request source-code write permission in the initial release.

### 9.2 Import flow

1. User installs or authorizes the GitHub App.
2. User pastes a PR URL or selects a synchronized PR.
3. Server imports PR metadata and exact Base and Head SHAs.
4. Server creates or reuses the corresponding Review Round.
5. User generates a Review Stack through an external agent or uploads one.

### 9.3 Webhook behavior

When a new commit changes the PR head SHA:

1. Preserve the previous Review Round.
2. Create a new immutable Review Round.
3. Mark the previous round as historical.
4. Offer `Update existing stack` as the default generation task.
5. Offer `Regenerate from scratch` as an explicit alternative.

### 9.4 GitHub surface

The optional Check Run may show:

```text
Review Stack available for <short SHA>
3 high-level units: 2 approved, 1 pending
8 low-level units: 7 agent-passed, 1 escalated
Open Review Workspace
```

Detailed discussion remains in Review Stack. Formal GitHub approval and merge stay in GitHub.

## 10. Review Stack generation and upload

### 10.1 Supported entry points

All entry points produce the same canonical result:

1. **CLI or SKILL push** from a local agent.
2. **One-file upload** through the web UI.
3. **Direct API integration** from a remote agent.
4. Future first-party server agent, implemented through the same protocol.

### 10.2 Intended local workflow

```bash
review-stack task pull <github-pr-url>
review-stack stack validate ./review-stack-output
review-stack stack push ./review-stack-output
```

The exact command names may change, but the first release must provide an equivalent low-friction path.

### 10.3 Portable bundle

The web UI accepts one `.reviewstack` archive through drag-and-drop or file selection.

Recommended structure:

```text
result.reviewstack
├── manifest.json
├── commits/
│   ├── 001.patch
│   ├── 002.patch
│   └── 003.patch
└── agent-result.json
```

The bundle must contain:

- Format version.
- Repository identity and PR number.
- Base SHA and Original Head SHA.
- Generator metadata.
- Stack title and rationale.
- Ordered Reframed Commit metadata.
- Sequential Git patches and their checksums.
- Dependencies.
- Review classifications and reasons.
- Agent warnings and unresolved assumptions.

The bundle contains data only. It must not contain executable scripts or commands that the server runs.

### 10.4 Multiple stacks for one SHA

One Review Round may contain several immutable Stack Revisions created by different agents or prompts. Authorized repository collaborators can select one as Active Stack. Changing Active Stack preserves every earlier revision and review record.

The UI displays generator, creation time, validation state, and review coverage before activation.

## 11. Reframed Commit hierarchy

### 11.1 Default ordering

When the change supports this structure, use:

1. High-level architecture and responsibility boundaries.
2. High-level shared infrastructure and interface contracts.
3. High-level representative end-to-end flow.
4. Uncertain or risky cases.
5. Low-level repeated applications of an approved pattern.
6. Low-level mechanical, generated, documentation, and cleanup changes.

Dependencies are displayed separately, but the main reading sequence remains high-to-low. Low-level preparation that is meaningless alone should be kept with the high-level commit it supports.

### 11.2 High-level classification

Classify a commit as high-level when it includes any of these:

- Architecture or module responsibility.
- Interface or behavioral contract.
- Ownership, lifetime, or resource management.
- Concurrency or asynchronous behavior.
- Error propagation or fallback strategy.
- Data model, schema, serialization, or migration.
- Backward compatibility.
- Security boundary.
- Behavior-changing refactor.
- First representative use of a new abstraction.
- A change whose impact cannot be determined reliably.

High-level commits require an explicit senior reviewer checkbox.

### 11.3 Low-level classification

Examples include:

- Formatting, straightforward naming, and documentation.
- Generated code.
- Verified mechanical refactoring.
- Repetitive call-site migration following an approved representative pattern.
- Behavior-preserving local cleanup.
- Test additions following an established pattern.
- Additional use cases with no meaningful deviation.

Low-level commits may be assigned to a user-selected review agent. Its result is reference evidence only: it never records approval, completes a Reframed Commit, or blocks an authorized human approval.

In the opt-in local hosted-generation experiment, Generate in background (including Regenerate Review Stack) also performs a separate AI review request for every low- or medium-risk Rephrased Commit. Only a valid passing result checks its Agent review indicator. High-risk commits are not automatically checked; failures, uncertainty, invalid responses, and provider unavailability remain unchecked. Medium-risk high-level or uncertain commits still require explicit human approval. Evidence is immutable and bound to the generation task, verified bundle, exact Base/Head pair, and each patch checksum. Existing revisions are retained; regeneration publishes a new verified draft rather than silently replacing the active revision.

### 11.4 Uncertain classification and escalation

- Uncertain commits are handled as high-level.
- Any high-level hunk makes the whole Reframed Commit high-level unless it is regrouped.
- A low-level agent check with a warning, failure, semantic deviation, or unresolved uncertainty may escalate the commit to a human reviewer.
- Humans can override a classification, but the override and reason are recorded.

### 11.5 Build and test expectations

- Every Reframed Commit must apply cleanly after its predecessors.
- The complete stack must satisfy final-tree identity.
- Individual commits are not required to build or pass tests.
- If build or test evidence exists, show `passed`, `failed`, `not run`, or `not independently buildable` without changing stack validity.

## 12. Agent-neutral review protocol

### 12.1 Principle

The product does not select the user's review agent. A user may run Codex, a custom SKILL, another coding agent, or an internal service. Review Stack owns the contract, validation, storage, permissions, and visualization.

### 12.2 Agent capabilities

Agents may independently declare these capabilities:

- `generate_stack`
- `update_stack`
- `check_low_level_commit`
- `generate_alternative_proposal`
- `prototype_staged_prs`

The server must not assume one agent supports every capability.

### 12.3 Task delivery

Support three integration styles:

- CLI pulls a task bundle and pushes a result.
- Web UI downloads a task bundle and uploads a result bundle.
- Registered remote agent receives a signed task reference and returns a result through the API.

A task contains only the necessary repository reference, SHAs, prior Stack Revision when applicable, classification policy, and output schema. Repository bytes may remain local when the agent already has the repo.

### 12.4 Low-level check result

An agent result for a low-level commit uses one of:

- `passed`
- `warning`
- `failed`
- `escalated`

It must also include:

- Checks performed.
- Evidence with file/symbol references.
- Deviations from the approved high-level pattern.
- Missing call sites or tests when detected.
- Tool results when available.
- Confidence and unresolved assumptions.

The application visualizes the result and applies the escalation policy. It does not reinterpret `passed` as a GitHub human approval.

### 12.5 Required interoperability assets

Publish and version:

- OpenAPI specification.
- JSON Schemas for task and result types.
- Example task and result bundles.
- CLI pack, validate, pull, and push commands.
- A reference SKILL that explains how an agent should generate and validate a stack.
- Machine-readable error output so an agent can repair an invalid result.

## 13. Review state model

### 13.1 High-level state

```text
pending -> in_review -> senior_approved
                   \-> changes_requested
```

### 13.2 Low-level state

```text
pending_agent_check -> agent_passed
                    -> agent_warning -> human_review
                    -> agent_failed  -> human_review
                    -> escalated     -> human_review
```

### 13.3 Scope completion

Display separate progress:

- Senior/high-level review.
- Human approval across every Reframed Commit, including low-level units.
- Low-level agent checks.
- Open Review Directions.
- Overall workspace readiness.

Completing senior scope must not imply that the whole PR is approved. Overall workspace readiness requires an authorized human approval for every unit in a non-empty stack. Agent evidence never completes a unit or blocks an authorized human approval; an approved unit may retain warning, failed, or escalated evidence as history.

## 14. Updating a stack for a new PR SHA

### 14.1 Default: update existing stack

The generation task includes the previous Active Stack. The agent should preserve semantic unit identity where possible, place new changes into existing or new units, and explain any reordering.

### 14.2 Optional: regenerate from scratch

Use when the PR architecture has materially changed or the previous stack is low quality. The new stack remains comparable to previous rounds but starts without assumed identity continuity.

### 14.3 Review carryover rules

- Same code patch, purpose, and dependencies: preserve human or agent review state.
- Metadata-only wording change: preserve state and show `metadata changed`.
- Code diff changed: `needs re-review`.
- A required dependency changed materially: `potentially affected`.
- Reliable match unavailable: treat as new.
- Removed unit: retain in history and mark removed.

Carryover must be determined from code, dependency, and semantic fingerprints rather than title or identifier alone.

## 15. Comparing Review Stacks across SHAs

The comparison engine maps units and reports:

- Added.
- Removed.
- Code changed.
- Metadata changed.
- Dependency affected.
- Unchanged and still valid.
- Unable to match.

The reviewer can:

- Compare any two Review Rounds.
- Compare two Stack Revisions for the same SHA.
- View a Reframed Commit's old and new patch.
- Filter to only units requiring review.
- See why a previous approval was preserved or invalidated.

## 16. Review Directions and author collaboration

### 16.1 Review Direction content

Each direction belongs to one Reframed Commit and contains:

- Title.
- Reviewer's understanding of the commit's intent.
- Main concern.
- Concrete impact or failure scenario.
- Desired outcome or invariant.
- Evidence links to lines, files, and symbols.
- Severity: blocking, important, suggestion, or question.
- Optional implementation ideas.
- Resolution status.

Inline comments may be attached as evidence under the direction. They should not force the author to reconstruct the main concern from many independent threads.

### 16.2 Owner responses

The owner can select:

- Accept direction and implement.
- Accept direction and request a generated prototype.
- Accept attached proposal.
- Partially accept and explain constraints.
- Reject with a consolidated rationale.
- Ask for clarification.

### 16.3 Alternative Proposal

When requested, a user-selected agent or reviewer creates a proposal from Original Head SHA. The author-facing diff is always:

```text
Original Head SHA -> Proposal Head
```

The proposal records rationale, affected files and symbols, validation evidence, assumptions, and an exportable patch. It never changes the Review Stack or original PR branch automatically.

## 17. Staged PR Prototype

This is a second-phase feature.

The agent groups Reframed Commits into stages and returns:

- Stage titles and purposes.
- Included units.
- Stage dependencies and merge order.
- Stages that may be reviewed in parallel.
- Per-stage tree, patch, and optional build/test status.
- Final combined-tree identity proof.

The application renders the prototype but creates no GitHub PR. A later explicit action may export local branches. Real PR creation is outside the initial release.

## 18. Functional requirements

### FR-1: GitHub connection

- Install GitHub App and list accessible repositories and PRs.
- Import exact base and head SHAs and complete changed content.
- Receive PR synchronization webhooks.
- Enforce repository access for every workspace request.

### FR-2: Review Round management

- Create one immutable Review Round per Base/Head pair.
- Preserve historical rounds.
- Detect stale head SHAs.
- Allow round-to-round comparison.

### FR-3: Stack ingestion

- Accept API push, CLI push, and `.reviewstack` upload.
- Validate schema, checksums, patch order, path safety, and SHAs.
- Apply patches in an isolated environment.
- Verify complete final-tree identity.
- Reject invalid stacks with precise, machine-readable diagnostics.

### FR-4: Stack management

- Store multiple immutable Stack Revisions per round.
- Select one Active Stack.
- Preserve all previous revisions and review records.
- Compare revisions for the same SHA.

### FR-5: Diff visualization

- Reframed Commit navigation.
- File tree.
- Unified and split diff.
- Syntax highlighting and large-diff virtualization.
- Collapse unchanged lines and ignore whitespace option.
- Original Diff access.

### FR-6: Classification and routing

- Record high, low, or uncertain classification with reason.
- Route high and uncertain commits to senior review.
- Route low commits to the selected agent.
- Escalate warnings, failures, and semantic deviations.
- Support audited human override.

### FR-7: Review tracking

- Track per-user human review state.
- Track agent checks separately.
- Track scope completion separately from GitHub approval.
- Carry state safely across rounds according to Section 14.3.

### FR-8: Stack comparison

- Match semantic units across rounds.
- Show status and per-unit code diff.
- Explain preserved and invalidated review state.

### FR-9: Review Directions

- Create and discuss a direction per Reframed Commit.
- Attach line references and inline evidence.
- Record severity and resolution.
- Support owner response states.

### FR-10: Alternative Proposals

- Accept reviewer edits or agent-generated proposals.
- Isolate proposal work from the original stack.
- Display clean Original Head to Proposal Head diff.
- Export patch and Markdown summary.

### FR-11: Agent integration

- Publish versioned schemas and OpenAPI.
- Issue scoped task tokens.
- Accept capability-specific results.
- Allow the user to select or identify the responsible agent.
- Never require the server to run uploaded agent code.

### FR-12: Optional GitHub Check

- Link to the current Review Round.
- Show high-level and low-level progress.
- Avoid posting detailed duplicated discussions.

## 19. Suggested data model

| Entity | Important fields |
| --- | --- |
| Repository | provider, owner, name, github_installation_id |
| PullRequest | repository_id, number, title, author, base_ref |
| ReviewRound | pull_request_id, base_sha, original_head_sha, created_at |
| StackRevision | review_round_id, source_agent_id, status, manifest_checksum, created_by |
| ActiveStack | review_round_id, stack_revision_id, selected_by, selected_at |
| ReframedCommit | stack_revision_id, stable_key, order, title, purpose, level, risk, confidence, patch_ref, tree_sha |
| CommitDependency | from_commit_id, to_commit_id |
| HunkMapping | commit_id, path, base_range, result_range, symbol |
| ReviewAssignment | commit_id, reviewer_or_agent, responsibility |
| HumanReviewState | commit_id, user_id, state, source_round_id |
| AgentRun | capability, agent_identity, task_version, status, result_ref |
| AgentCheck | commit_id, agent_run_id, verdict, evidence, confidence |
| ReviewDirection | commit_id, author_id, severity, title, concern, desired_outcome, state |
| DirectionMessage | direction_id, author_id, body, evidence_refs |
| AlternativeProposal | direction_id, original_head_sha, proposal_head_tree, status |
| StackMatch | old_commit_id, new_commit_id, match_type, confidence, review_effect |
| StagedPrototype | stack_revision_id, agent_run_id, status |
| PrototypeStage | prototype_id, order, included_commits, tree_sha, validation_state |

Large patch content and Git objects should live in encrypted object or Git storage rather than database rows.

## 20. API outline

```text
POST   /api/github/import-pr
GET    /api/prs/:owner/:repo/:number
GET    /api/prs/:id/rounds
POST   /api/rounds/:id/agent-tasks
POST   /api/rounds/:id/stacks
GET    /api/stacks/:id
POST   /api/stacks/:id/activate
GET    /api/stacks/:id/commits
POST   /api/commits/:id/human-review
POST   /api/commits/:id/agent-checks
POST   /api/commits/:id/directions
POST   /api/directions/:id/messages
POST   /api/directions/:id/proposals
GET    /api/comparisons?from=<stack>&to=<stack>
POST   /api/stacks/:id/staged-prototype-tasks
```

Every mutation uses authenticated repository authorization, optimistic concurrency, idempotency keys, and audit records.

## 21. Suggested implementation architecture

- **Web application:** Next.js and TypeScript.
- **Database:** PostgreSQL with Prisma.
- **Git processing:** isolated bare repository cache plus per-job temporary worktrees.
- **Diff rendering:** Monaco or another virtualized syntax-aware diff component.
- **GitHub integration:** GitHub App and webhook receiver.
- **Object storage:** encrypted patches, manifests, task bundles, and agent results.
- **Job system:** persistent database-backed jobs initially; dedicated queue when concurrency requires it.
- **Agent integration:** REST API, JSON Schema, CLI, and reference SKILL.

```mermaid
flowchart TD
    GH["GitHub App"] --> API["Review Stack API"]
    UI["Review UI"] --> API
    CLI["CLI / SKILL"] --> API
    AG["User-selected agent"] --> CLI
    API --> DB["Metadata database"]
    API --> JOB["Validation jobs"]
    JOB --> GIT["Isolated Git workspace"]
    GIT --> OBJ["Patch and Git storage"]
```

## 22. Security requirements

- Use least-privilege GitHub permissions.
- Re-check repository access when opening a shared workspace.
- Encrypt access tokens, patches, and stored Git data.
- Treat uploaded archives and agent results as untrusted.
- Reject absolute paths, path traversal, symlinks, Git hooks, unexpected executables, invalid checksums, excessive expansion, and unsupported bundle versions.
- Never run a command supplied in an agent result.
- Disable Git hooks for all server operations.
- Run patch application and optional validation in isolated sandboxes with resource limits.
- Do not send repository source to a model chosen by the application, because the application does not choose or host the user's agent in v1.
- Maintain an audit log for stack activation, classification overrides, human approvals, agent checks, and proposal exports.

## 23. Delivery phases

### Phase 1: Review Stack core

- GitHub App connection and PR import.
- Review Round creation per SHA.
- `.reviewstack` schema and deterministic validator.
- CLI/SKILL task, validate, and push workflow.
- Multiple Stack Revisions and Active Stack.
- GitHub-style Reframed Commit diff UI.
- High/low/uncertain classification.
- Senior checkbox and external agent-check result ingestion.
- Original Diff view.

### Phase 2: Incremental review and collaboration

- Update-existing-stack tasks for new SHAs.
- Regenerate-from-scratch tasks.
- Stack-to-stack matching and diff.
- Safe review-state carryover.
- Review Directions and consolidated discussions.
- Alternative Proposal upload, display, and patch export.
- Optional GitHub Check summary.

### Phase 3: Staged PR Prototype

- Prototype task protocol.
- Stage visualization and dependency graph.
- Per-stage validation status.
- Local branch export after explicit confirmation.

## 24. Acceptance criteria

### AC-1: No source-side effects

Importing, generating, uploading, activating, and reviewing a stack causes no GitHub source or PR mutation.

### AC-2: Final-tree identity

Every valid Review Stack mechanically reconstructs a tree identical to Original Head SHA. Invalid output cannot be activated.

### AC-3: Agent interoperability

A stack generated by a compatible local Codex SKILL and one produced by another compatible agent pass through the same validation and render through the same UI without agent-specific application code.

### AC-4: One-file upload

A user with repository access can drag one valid `.reviewstack` file into the correct Review Round and reach the rendered stack without copying individual patches or descriptions.

### AC-5: Multiple stacks per SHA

Two Stack Revisions can coexist for the same Review Round. Selecting one as Active does not delete or mutate the other.

### AC-6: Hierarchical routing

High-level and uncertain commits require senior action. Low-level commits accept a selected agent's check. Warning, failure, and escalation results remain incomplete until handled by a human.

### AC-7: Complete coverage

Every changed path and hunk from Base SHA to Original Head SHA is represented in the complete sequential stack. The Original Diff remains accessible.

### AC-8: No per-commit build requirement

A stack may be valid when an intermediate commit does not independently build, provided patches apply sequentially and final-tree identity passes. The UI displays the validation state honestly.

### AC-9: New SHA review reduction

After a PR update, the application creates a new Review Round and reports which semantic units are unchanged, changed, new, removed, or dependency-affected. Unchanged valid reviews may carry over; changed code cannot remain approved silently.

### AC-10: Senior scope accuracy

Completing every high-level checkbox marks senior scope complete but does not mark the whole PR approved while other required scopes remain incomplete.

### AC-11: Structured direction

A reviewer can create one Review Direction spanning multiple files in a Reframed Commit, attach line evidence, and receive one consolidated owner response.

### AC-12: Clean proposal comparison

An Alternative Proposal is displayed strictly as Original Head SHA to Proposal Head and contains no Review Stack reconstruction noise.

### AC-13: Access control

A user without current access to the underlying private repository cannot open its Review Rounds, stacks, discussions, or proposals.

## 25. Codex execution instructions

Treat this document as the product source of truth. Implement one runnable vertical slice at a time in the phase order above. Do not add GitHub source-code write permissions. Do not embed a mandatory model provider. Build the versioned interoperability schemas, validator, and exact tree-identity integration test before implementing automated review state or proposals.

For routine technical choices, choose the smallest design that supports the specified invariants. Record assumptions in the repository README. Stop and request a product decision only when a choice would change an approved user flow, security boundary, data ownership rule, or invariant.
