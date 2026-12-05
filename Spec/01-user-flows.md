# Review Stack — User Flows

## 1. Purpose

This document defines how reviewers, PR owners, and external review agents move through the product. It owns navigation decisions, branch conditions, stale-version behavior, and recovery paths. Screen layout belongs to `02-ui-ux-spec.md`.

## 2. Shared flow rules

- Every review action occurs within a selected Review Round and exact Original Head SHA.
- The global PR header always displays the selected SHA and whether it is current or historical.
- A generated or uploaded stack remains a draft until deterministic validation succeeds.
- Selecting an Active Stack does not delete competing Stack Revisions.
- Human approval and agent check are displayed as separate states.
- A stale workspace remains readable; actions that could be mistaken for current review require the user to switch to the current round or explicitly continue historically.

## 3. GitHub connection and first PR import

### Preconditions

- User is signed in.
- GitHub App is not installed or the desired repository is not yet authorized.

### Happy path

1. User selects **Connect GitHub**.
2. Product redirects to GitHub App installation or repository authorization.
3. User selects repositories.
4. Product returns to repository list and begins metadata synchronization.
5. User opens a repository and selects a PR, or pastes a PR URL.
6. Server resolves Base SHA and current Head SHA.
7. Server creates the PR workspace and first Review Round.
8. If no valid stack exists, the empty state offers agent task creation and bundle upload.

### Failure paths

- Repository not authorized: show GitHub installation management link.
- PR not found: distinguish nonexistent PR from insufficient permission.
- Fork head unavailable: preserve PR metadata and explain what content permission is missing.
- GitHub rate limit: show retry timing and keep the import job resumable.

## 4. Generate a Review Stack with a local agent

```mermaid
flowchart TD
    A["Open empty Review Round"] --> B["Create generate_stack task"]
    B --> C["Copy CLI command or download task bundle"]
    C --> D["User runs selected local agent or SKILL"]
    D --> E["Agent validates locally"]
    E --> F["Push result or upload bundle"]
    F --> G["Server validates schema and Git identity"]
    G -->|Valid| H["Draft Stack Revision"]
    G -->|Invalid| I["Diagnostics for agent repair"]
    H --> J["Preview and activate"]
```

### Interaction details

1. User selects **Generate Review Stack**.
2. Product creates a scoped task for the selected Review Round.
3. User chooses one integration path:
   - Copy CLI command.
   - Download task bundle.
   - Send task to a registered remote agent.
   - Upload a result already produced locally.
4. Product shows task status without claiming the agent is under server control.
5. Agent pushes a result or user uploads one `.reviewstack` file.
6. Server validates archive safety, schema, checksums, patch application, hunk coverage, and final-tree identity.
7. Valid result becomes a draft Stack Revision.
8. User previews generator metadata, hierarchy, and coverage, then selects **Activate Stack**.

### Invalid result recovery

- Display the first failing Reframed Commit.
- Display a stable error code, human message, and machine-readable diagnostics download.
- Keep the original task and result attempt history.
- Offer a copyable repair command for the local agent.
- Do not partially visualize an invalid stack as review-ready.

## 5. Upload a one-file Review Stack

1. User drags a `.reviewstack` file onto the empty state or upload dialog.
2. Client performs extension and coarse size checks.
3. Server inspects the archive without executing content.
4. Product displays declared repository, PR, Base SHA, and Head SHA.
5. If it matches the current workspace, validation continues.
6. If it belongs to another accessible PR or round, offer navigation to that destination.
7. If repository access is missing, reject before revealing code content.
8. Valid result follows the same draft-preview-activate flow as API push.

## 6. Review an Active Stack

1. User opens the current Review Round.
2. Product opens the Active Stack with a compact Reframed Commit selector above the first relevant commit's full-width Files-changed workspace. Each option shows Agent review reference evidence and Approval as separate states; it does not imply that reading, viewing, or an Agent Check is approval.
3. User selects Reframed Commits from the dropdown without leaving the review workspace. The selected commit is URL-addressable, and navigation lands at its `Rephrased Commit N` heading instead of the Stack-page top.
4. User sees recorded Agent review reference evidence, approval, risk, and evidence-derived changed-line status before reading purpose, classification reason, dependencies, focused questions, and the files owned by that commit. File Viewed state is personal reading progress only and never changes these recorded review states.
5. For every Rephrased Commit, an authorized reviewer chooses:
   - Approve unit.
   - Request direction change.
   - Leave evidence/comment without deciding.
6. For a low-level unit, product may show the selected agent check and evidence as reference material only.
7. Agent warnings, failures, or escalations draw attention but do not block or replace human approval.
8. Product returns to the ordered commit index or offers the next incomplete unit after an explicit action.

### Personal Reading State (Viewed Checkbox)

Each reviewer maintains an independent personal reading status on Reframed Commits, analogous to GitHub's file-level Viewed checkbox:
- Reviewers mark units as viewed (`[ ] Viewed` or shortcut `v`) as they read through the stack.
- Marking a unit as viewed tracks personal review completion (`X/Y viewed`) and visually dims or marks the read commit.
- Personal viewed state is local/per-reviewer and does not mutate the team-level `Review Record` approval status.

### Original-diff escape hatch

At any time the user can switch to **Original Diff**. The product preserves the current file and approximate source location when possible.

## 7. Select an agent for low-level checks

1. User opens a low-level unit with no completed check.
2. Product shows compatible registered agents plus **Use my own agent**.
3. If a registered agent is selected, product issues a capability-scoped task.
4. If own agent is selected, product provides CLI/task bundle instructions.
5. Agent returns `passed`, `warning`, `failed`, or `escalated` with evidence.
6. Product stores the result separately from human review.
7. Warning, failure, and escalation create a human attention item.

The product never silently chooses an agent for the user unless an organization or repository default has already been configured.

## 8. PR receives a new commit

1. GitHub webhook reports a new Head SHA.
2. Server creates a new immutable Review Round.
3. Existing viewers see a stale banner with the new SHA.
4. The current historical round remains readable.
5. User opens the current round and chooses:
   - **Update Active Stack**, default.
   - **Regenerate from scratch**.
   - **Upload existing result**.
6. Update task includes the previous Active Stack and new Git diff.
7. New Stack Revision is validated and activated.
8. Stack comparison maps old and new semantic units.
9. Review-state carryover is computed and explained.

## 9. Compare Review Stacks

1. User selects source and target Stack Revisions.
2. Product defaults to previous Active Stack versus current Active Stack.
3. Comparison summary shows added, removed, changed, metadata-only, dependency-affected, unchanged, and unmatched units.
4. User filters to **Needs review**.
5. Selecting a mapped unit displays:
   - Old and new purpose/classification.
   - Patch-to-patch diff.
   - Dependency changes.
   - Previous review state and why it carried or expired.
6. User can jump directly into review of the new unit.

## 10. Choose among multiple stacks for one SHA

1. User opens Stack Revision switcher.
2. Product lists revisions with generator, time, hierarchy summary, validation, and review coverage.
3. User compares two revisions if needed.
4. Authorized collaborator selects **Make Active**.
5. Product records activation and updates the default PR workspace view.
6. Previous Active Stack remains immutable and accessible.

If a stack already has review activity, activation dialog explains that review state is not automatically transferable across materially different stack organizations.

## 11. Create and resolve a Review Direction

1. Reviewer selects **Request Direction Change** on one Reframed Commit.
2. Form asks for:
   - Reviewer's understanding of intent.
   - Main concern.
   - Concrete impact.
   - Desired outcome.
   - Severity.
3. Reviewer attaches line, file, symbol, or commit evidence.
4. Reviewer may add implementation ideas, clearly marked optional.
5. PR owner receives one consolidated direction thread.
6. Owner responds with one of the defined response states.
7. Reviewer may resolve, keep blocking, or request clarification.
8. When a newer Review Round supersedes the commit, product maps the direction or marks it historical; it never silently moves the thread.

## 12. Generate an Alternative Proposal

1. Reviewer or owner selects **Generate Prototype** within a Review Direction.
2. User chooses a compatible agent or own-agent task flow.
3. Task is bound to Original Head SHA and the Review Direction.
4. Agent returns Proposal Head, patch, rationale, and validation evidence.
5. Server verifies proposal artifact consistency.
6. Product displays only `Original Head SHA -> Proposal Head`.
7. Owner can download patch, state they will implement independently, or reject the proposal.
8. Product never applies the proposal to GitHub automatically in the initial release.

## 13. Prototype staged PRs

1. User selects **Prototype staged PRs** from a validated stack.
2. User chooses an agent or own-agent task.
3. Agent groups Reframed Commits into stages and supplies dependency and optional validation evidence.
4. Server verifies that all stages together reconstruct Original Head SHA.
5. UI shows stages, merge order, parallel-review opportunities, and build/test status.
6. User may export the plan; no GitHub PR is created.

## 14. Historical and permission states

### Historical round

- Readable with clear historical banner.
- Comments may be added only when explicitly continuing historical discussion.
- New approval defaults to disabled; user must acknowledge historical SHA.
- Proposal generation remains allowed but is labeled historical.

### Lost repository access

- Revoke workspace access immediately on next authorization check or webhook.
- Do not display cached code, summaries, or discussions.
- Retain audit metadata according to policy without user-facing code exposure.

### Closed or merged PR

- Workspace becomes read-mostly.
- Preserve rounds and decisions.
- Disable new Active Stack selection unless an administrator reopens analysis mode.

## 15. Notification rules

Notify only for actionable transitions:

- Senior unit assigned or escalated.
- Agent task finished or failed.
- Review Direction created or replied to.
- Proposal ready.
- PR head changed after review began.

Do not notify users for every Reframed Commit status change in a batch. Group notifications by Review Round.
