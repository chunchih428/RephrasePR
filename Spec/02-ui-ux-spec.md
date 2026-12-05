# Review Stack — UI/UX Specification

## 1. UX objective

The interface should make a large PR feel like a short sequence of decisions. It should preserve access to every changed line while directing each reviewer toward the units that require their responsibility.

The product borrows familiar GitHub review patterns for file navigation and diffs. Its distinctive interaction is the Review Stack: SHA-bound, hierarchical, role-routed, and comparable across review rounds.

## 2. Experience principles

1. **SHA is always visible.** Users must know exactly which PR version they are reviewing.
2. **Decision before detail.** Show purpose, classification, risk, and review question before opening thousands of diff lines.
3. **Role-aware focus.** Senior reviewers see high-level, uncertain, high-risk, and escalated units first.
4. **Full code remains reachable.** Compression and summaries never remove access to the Original Diff.
5. **Agent evidence is inspectable.** Never show a bare AI “pass.”
6. **Historical state is explicit.** New pushes cannot silently invalidate the user's frame of reference.
7. **Few-touch collaboration.** One Review Direction should consolidate one design concern across files.
8. **Irreversible-looking actions are clear.** Activating a stack changes the team default but does not delete history; copy explains that before confirmation.

## 2A. GitHub Primer design baseline

The application should feel like a specialized extension of GitHub code review. Use the official GitHub Primer Product UI system as the default source for layout, components, design tokens, interaction patterns, accessibility behavior, and icons.

Required implementation baseline:

- Use `@primer/react` for supported product components.
- Use Primer Primitives/CSS variables for color, spacing, typography, border, radius, and shadow.
- Use GitHub's system-font stack for interface text and its system monospace stack for code; do not require a paid web font.
- Use `@primer/octicons-react` for interface icons.
- Support Primer-compatible light and dark color modes.
- Prefer a documented Primer component over a custom replacement.
- When Primer marks a component deprecated, use its documented successor rather than copying the deprecated pattern.
- Extend Primer through composition and tokens. Do not fork component internals merely to match a mockup.

Reference documentation:

- Primer: <https://primer.style/>
- Product UI components: <https://primer.style/product/components/>
- Octicons: <https://primer.style/octicons/>
- Accessibility: <https://primer.style/accessibility/>

### Component mapping

| Product need | Primer basis |
| --- | --- |
| Overall page regions | `PageLayout` / `SplitPageLayout` |
| PR title and action area | `PageHeader`, `Breadcrumbs`, `Button`, `ButtonGroup` |
| Main PR tabs | `UnderlineNav` with `CounterLabel` |
| Review Stack list | `ActionList` or `NavList`, composed with status metadata |
| Repository/file hierarchy | `TreeView` |
| State and category badges | `Label`, `LabelGroup`, `StateLabel` |
| Stack/round selection | `ActionMenu`, `SelectPanel` |
| Filters | `TextInput`, `Token`, `SelectPanel`, `SegmentedControl` |
| Tables | `DataTable` |
| Empty state | `Blankslate` |
| Stale/error notices | `Banner`, `InlineMessage` |
| Dialogs | `Dialog` / `ConfirmationDialog` |
| Forms | `FormControl`, `TextInput`, `Textarea`, `Checkbox`, `RadioGroup` |
| Loading | `SkeletonBox`, `SkeletonText`, `Spinner` |
| Progress | `ProgressBar` plus visible text |
| Relative timestamps | `RelativeTime` |
| Keyboard help | `KeybindingHint`, `Tooltip` |
| Activity history | `Timeline` |
| Icons | Octicons only unless no semantically suitable icon exists |

### GitHub interaction fidelity

- Preserve GitHub-like PR information density rather than using large marketing-style cards.
- File paths, branch names, SHAs, authors, timestamps, and state labels should follow familiar GitHub visual patterns.
- Diff gutters, inline comment affordances, viewed-file controls, unified/split selection, and line selection should behave as close to GitHub review as practical.
- Primary actions use GitHub/Primer button hierarchy: one primary action in a region, secondary default buttons, and danger styling only for destructive operations.
- Navigation counters use `CounterLabel` rather than custom badge styling.
- PR open/closed/merged state uses `StateLabel`; Review Stack-specific states use `Label` with Primer semantic tokens.
- Use concise tooltips only for icon actions; actions with non-obvious consequences retain visible text labels.

### Allowed custom components

Create custom domain components only where GitHub has no equivalent:

- `ReviewRoundTabs`
- `StackRevisionSwitcher`
- `ReframedCommitRow`
- `ReviewLevelBadge`
- `AgentCheckCard`
- `StackComparisonMapping`
- `ReviewDirectionSummary`

These components must be composed from Primer primitives and preserve Primer focus, keyboard, theme, and density behavior.

## 3. Target viewport and accessibility

- Primary experience: desktop, minimum supported width 1180 px.
- Functional tablet experience: 768–1179 px using collapsible panels.
- Mobile: overview, notifications, and discussion reading; full diff review is not an MVP target.
- Meet WCAG 2.2 AA for color contrast, focus, keyboard access, labels, and status communication.
- Status must never rely on color alone.
- Diff additions/deletions use theme-aware accessible colors.

## 4. Route map

```mermaid
flowchart TD
    A["/ — Workspace home"] --> B["/repositories"]
    B --> C["/:owner/:repo/pulls"]
    C --> D["/pulls/:number/overview"]
    D --> E["/rounds/:headSha/stack/:stackId"]
    D --> F["/rounds/:headSha/original"]
    D --> G["/rounds/:headSha/compare"]
    D --> H["/rounds/:headSha/directions"]
    D --> I["/rounds/:headSha/prototype"]
    A --> J["/agents"]
    A --> K["/tasks/:taskId"]
```

Canonical routes:

| Route | Purpose |
| --- | --- |
| `/` | Recent workspaces, assigned review, task status |
| `/repositories` | Connected GitHub repositories |
| `/:owner/:repo/pulls` | PR list and import |
| `/:owner/:repo/pulls/:number/overview` | PR-level overview across rounds |
| `.../rounds/:headSha/stack/:stackId` | Main Review Stack experience |
| `.../rounds/:headSha/stack` | Empty Review Stack setup for a Round without an Active Stack |
| `.../rounds/:headSha/original` | Original GitHub-equivalent diff |
| `.../rounds/:headSha/compare` | Stack comparison |
| `.../rounds/:headSha/directions` | Consolidated Review Directions |
| `.../rounds/:headSha/prototype` | Staged PR Prototype |
| `/agents` | Agent profiles, defaults, and integration instructions |
| `/tasks/:taskId` | Agent task progress, input, results, diagnostics |

## 5. Global application shell

### Header

- Product logo/name.
- Repository and PR breadcrumb when inside a workspace.
- Global search or jump-to-PR command.
- Agent task activity indicator.
- Notifications.
- User/account menu.

### PR context bar

Persistent below the header on all PR routes:

- PR number and title.
- An unlabeled selected-Head-SHA dropdown aligned at the far right of the title row.

Do not repeat PR open/current badges, owner, base branch, feature branch, or Head metadata in the persistent bar. These details belong to Overview so the review workspace header remains compact.

### Primary PR navigation

Tabs:

- Overview
- Review Stack
- Original Diff
- Changes
- Directions
- Staged PRs

Show counters only when meaningful, such as `Directions 2` or `Changes 4`.

## 6. Home dashboard

### Purpose

Let a reviewer resume actionable work without browsing repositories.

### Sections

1. **Assigned to me**
   - High-level commits awaiting senior review.
   - Escalated low-level commits.
   - Review Direction replies.
2. **Recent PR workspaces**
   - Repository, PR, current SHA, high-level progress, agent progress, stale state.
3. **Agent tasks**
   - Running, waiting for upload, failed, completed.
4. **Import PR**
   - Paste URL.
5. **Upload Review Stack**
   - Drag-and-drop `.reviewstack`.

### Empty state

Explain the two primary entry points:

- Connect GitHub and choose a PR.
- Upload a Review Stack generated locally.

Primary CTA is **Connect GitHub**; secondary is **Upload result**.

## 7. Repository and PR list

### Repository list

- Search and organization filter.
- GitHub installation/account badge.
- Last sync and error state.
- Open PR count with active Review Stack count.

### PR table

Columns:

- PR number/title.
- Author.
- GitHub state.
- Current Head short SHA.
- Active Stack status.
- Senior progress.
- Agent-check progress.
- Open blocking directions.
- Updated time.

Default sort places assigned or stale work first.

## 8. PR overview

### Purpose

Explain the PR's review history before the user enters a specific stack.

### Layout

#### Summary row

- Owner, merge-target branch, feature branch, and selected Head SHA.
- Number of Review Rounds.
- Active Stack generator.
- Senior review progress.
- Low-level check progress.
- Blocking direction count.

#### Review Round timeline

Each round card displays:

- Short SHA and timestamp.
- Current/historical marker.
- Active Stack name.
- Added/changed units versus previous round.
- Review progress.
- Link to round.

#### Attention panel

- High-level commits pending.
- Escalated low-level commits.
- Stale proposals.
- Failed agent tasks.

#### Actions

- Open GitHub PR.
- Generate or update stack.
- Upload stack.
- Compare rounds.
- Open GitHub PR.

## 9. Review Round and Stack selectors

### Review Round selector

Use horizontal tabs for the most recent rounds and a dropdown for older ones.

Tab content:

```text
c31d4a Current · 3 changed
b27c91 Reviewed
a91f20 Historical
```

Switching rounds changes the full workspace context. Unsaved discussion drafts require confirmation.

### Stack Revision selector

Visible inside Review Stack:

- Active marker.
- Generator name.
- Created by/time.
- Validation state.
- Unit count and hierarchy summary.
- Review activity count.

Actions:

- Preview revision.
- Compare revisions.
- Make Active, permission gated.
- Copy generation metadata.

Activation confirmation states that history is preserved and explains review-state consequences.

## 10. Empty Review Round

When no validated stack exists, show:

### Primary card: Generate with an agent

- Explanation of expected result.
- **Create agent task** button.
- Agent selector with repository default and **Use my own agent**.

### Secondary card: Upload result

- Drag-and-drop target.
- Accepted format and size.
- Download schema/example links.

### Tertiary link: View Original Diff

The reviewer can begin raw review without waiting for stack generation.

## 11. Main Review Stack screen

### Desktop structure

The Active Stack uses a compact Rephrased Commit dropdown above one full-width GitHub Files-changed-style workspace. Do not reserve a permanent side rail for commit navigation.

Do not render every commit's diff at once. Do not provide an `All commits` diff mode. The selected commit is URL-addressable and changing it updates the workspace below the selector.

Selecting a different commit navigates to the selected `Rephrased Commit N` heading rather than resetting the viewport to the top of the Stack page.

### Stack panel header

- Stack name.
- One compact, data-derived review status for all `N Rephrased Commits`.
- Do not repeat generator identity, aggregate changed-file/line totals, Active, final-tree verification, or a Senior-scope completion banner in this header.

### Reframed Commit row

Each dropdown option is one keyboard-accessible navigation target and includes:

- Sequence number.
- Title.
- `High`, `Low`, or `Uncertain` label.
- Risk icon and textual tooltip.
- Two separate status cells: reference-only `Agent review` and authoritative `Approval`. Use `Not required` where reference evidence does not apply.
- High-, Medium-, or Low-level presentation. Domain `uncertain` remains explicit in accessible text and follows its Senior-review routing; it is not silently reclassified.
- Cross-round state: new, changed, dependency-affected, unchanged.
- Direction indicator.

Group rows visually by hierarchy without hiding linear order.

Do not put one aggregate completion checkbox at the left of a commit option. Agent review reference evidence and Approval use separate compact status marks. Reading, Agent review, and Approval are distinct states. Only Approval contributes to reviewed progress. Commit options do not show file or changed-line counts and do not gain text underlines on hover.

### Filters

- Needs my review.
- High-level.
- Escalated.
- Changed since previous round.
- Has open direction.
- Completed.

### Commit review workspace

- Back navigation to the Reframed Commit index and the selected commit's title/context.
- Search/filter controls and a vertical file-diff stream scoped to the selected commit.
- Unified/split toggle.
- Split view is a real two-pane Base/Rephrased Commit diff. Deletions render only on the Base side, additions only on the Rephrased Commit side, context appears on both sides, and each comment anchor remains attached to its original side and line.
- Ignore whitespace.
- Collapse unchanged lines.
- Previous/next file and hunk.
- A per-file `Viewed` control. Viewed is personal reading progress and never changes Agent or Senior review state.
- Line selection creates a pending inline comment/evidence item bound to the exact file, side, line, commit, Stack, and Head SHA.
- Activating a line comment opens a GitHub-like Write/Preview composer beneath that line. Cancel, a second activation of the same line, Escape, or an outside pointer action dismisses an unsubmitted composer.
- After submission, render the pending comment as a collapsible conversation at its line anchor with author, pending state, reply affordance, and an explicit withdraw action. Preserve the old/new line-number gutters, start an accented anchor band immediately to their right, and inset the conversation card within that band instead of aligning the card itself to the code text. Pending comments remain local review drafts until the review is submitted and acknowledged.
- Do not repeat an always-visible file-level comment composer below every file. A comment icon in each file header opens one on-demand composer anchored to that exact file.
- The Rephrased Commit review composer is not a fixed page section. The changed-files toolbar's `Submit review` action opens it as a modal dialog; outside pointer, Escape, Cancel, or Close dismisses it when no submission is in flight. It contains only `Comment` and authorized `Approve` decisions.

Commit context is shown in the main reading flow in this order: purpose, ordering reason, classification, risk/dependencies, focused questions, evidence, and Directions.

Immediately below the selected commit purpose, show one changed-files toolbar containing the file count followed immediately by compact addition/deletion totals, then immutable risk and review-level labels, personal Viewed progress, and the review action. Place the prominent recorded-state cards for reference-only Agent review and authoritative Approval immediately after this toolbar. They are not personal `Viewed` controls. An Agent Check never implies approval, never contributes to reviewed progress, and never blocks an authorized approval. Changed-line totals are computed from the selected commit's file evidence rather than presentation constants.

Pending inline, file, and commit comments are submitted together with the commit review. Drafts must not be presented as persisted until the server acknowledges them. Senior approval is likewise derived from the authorized, exact-target Review Record returned by the server; the client must not hardcode or optimistically invent an approved state.

### Primary actions by state

| State | Primary action |
| --- | --- |
| Any commit pending | `Approve` |
| High in review | `Approve` or `Request direction change` |
| Low without agent evidence | Optional `Run agent check` |
| Low with agent evidence | `View evidence` |
| Low warning/failed/escalated | `Review reference evidence` |
| Completed | `Reopen review` in overflow menu |

`Request direction change` remains available alongside the primary action.

## 12. Senior Review Mode

Senior mode is a filter and workflow, not a different source of truth.

### Included units

- High-level.
- Uncertain.
- High risk.
- Low-level escalated by an agent.
- Units whose high-level dependencies changed.

### Behavior

- Open first incomplete included unit.
- Show estimated count and changed lines for the senior scope.
- After approval, advance to the next incomplete unit.
- Completion banner says **Senior scope complete**, never **PR approved**.
- Summary lists outstanding agent, domain, and direction work.

## 13. Agent check presentation

### Agent selector

- Repository default first.
- Compatible agents based on capability.
- **Use my own agent** always available.
- Show agent identity and last successful run; avoid quality rankings without evidence.

### Check result card

- Verdict: passed, warning, failed, escalated.
- Agent name/version and completion time.
- Checks performed.
- Evidence grouped by category.
- Pattern consistency summary.
- Deviating call sites.
- Tool/build/test results.
- Confidence and unresolved assumptions.
- Link to raw structured result for advanced users.

A passed result uses `Agent checked`; it never uses `Approved`.

## 14. Original Diff screen

- GitHub-like changed-file navigation.
- Full Base-to-Head diff.
- Filters for file type, generated, viewed, and review hierarchy.
- Annotation showing which Reframed Commit owns each hunk.
- Selecting annotation returns to the corresponding stack unit.
- Coverage warning if any hunk lacks a mapping; a valid stack should normally show none.

## 15. Stack comparison screen

### Selector bar

- From Review Round and Stack Revision.
- To Review Round and Stack Revision.
- Default: previous Active Stack to current Active Stack.

### Summary

Cards for:

- Added.
- Changed.
- Removed.
- Dependency-affected.
- Metadata-only.
- Unchanged.
- Unmatched.

### Mapping table

Columns:

- Old unit.
- New unit.
- Match confidence.
- Change type.
- Review-state effect.
- Required action.

### Unit comparison

- Old/new title, purpose, hierarchy, classification, and dependencies.
- Patch-to-patch or final-effect diff.
- Explanation of why approval carried or expired.
- **Review new unit** action.

## 16. Review Direction UI

### Creation drawer

Fields:

- Understanding of intent.
- Main concern.
- Concrete impact.
- Desired outcome.
- Severity.
- Optional implementation idea.
- Attached evidence.

Draft can be saved privately. Publishing notifies the PR owner and relevant reviewers.

### Direction page/thread

- Direction summary remains pinned above messages.
- Evidence grouped by file and symbol.
- Messages support Markdown and code references.
- Owner response uses one explicit response-state control.
- Resolution timeline records state changes.
- **Generate Prototype** appears only after a direction exists.

### Direction states

- Draft.
- Open.
- Owner accepted.
- Owner partially accepted.
- Owner rejected.
- Clarification requested.
- Proposal ready.
- Resolved.
- Superseded by newer round.

## 17. Alternative Proposal UI

### Header

- Direction title.
- Original Head SHA.
- Proposal Head tree identifier.
- Generator and validation status.

### Body

- Problem and desired outcome.
- Proposed approach.
- Affected files/symbols.
- Assumptions and unresolved items.
- Clean Original Head to Proposal diff.
- Validation evidence.

### Owner actions

- Download patch.
- Accept direction and implement myself.
- Mark proposal useful.
- Partially accept.
- Reject with reason.

Avoid an `Apply to PR` action in the initial release.

## 18. Agent task UI

### Create task dialog

- Capability.
- Target PR/round/stack/commit.
- Agent choice.
- Minimal context summary.
- Expiration.

### Task page

- Task state: waiting, running externally, result uploaded, validating, valid, invalid, expired, canceled.
- Copyable CLI command.
- Download task bundle.
- Upload result.
- Diagnostics history.
- Cancel/reissue actions.

The UI should not display fake percentage progress for external agents. Show event milestones and elapsed time.

## 19. Staged PR Prototype UI

- Stage cards arranged by merge dependency.
- Each stage shows purpose, included commits, file count, review owners, and optional validation.
- Selecting a stage opens its cumulative diff.
- Parallel-review stages share a visual lane.
- Final identity badge covers the complete prototype only.
- Export plan action; branch export belongs to a later phase.

## 20. Status vocabulary and visual semantics

Use consistent labels across the application.

| Concept | Allowed labels |
| --- | --- |
| Round freshness | Current, Historical, Stale |
| Stack validity | Draft, Validating, Verified, Invalid |
| Human review | Pending, In review, Senior approved, Changes requested |
| Agent check | Not run, Running, Passed, Warning, Failed, Escalated |
| Cross-round unit | Added, Changed, Removed, Dependency affected, Metadata changed, Unchanged, Unmatched |
| Direction | Draft, Open, Accepted, Partially accepted, Rejected, Clarification, Resolved, Superseded |

Use icons plus text. Reserve red for invalid, failed, blocking, or lost-access states. Use amber for warning, uncertain, stale, and dependency-affected states.

## 21. Loading, empty, and error states

### Loading

- Skeleton PR metadata and stack rows.
- Diff area loads per file and can stream large patches.
- Preserve navigation during background status refresh.

### Empty

- No connected repositories.
- No PRs.
- No Review Stack for current round.
- No directions.
- No changes requiring re-review.
- No compatible registered agent.

Each empty state explains why it is empty and offers one primary next action.

For `No PRs`, **Check for new pull requests** performs a read-only refresh against the repository upstream, preserves the current page while checking, and then either renders newly discovered open PRs or announces that none were found. Failure is explicit and offers manual PR-number import; the control must never be a link back to the unchanged page.

For `No Review Stack for current round`, the Review Stack navigation remains valid and opens the SHA-bound setup page instead of a 404 or a fabricated Stack. The page shows the immutable repository, PR, Base SHA, and Head SHA, then offers both supported entry points: upload one constrained `.reviewstack` archive or create a scoped `generate_stack` task for a compatible AI agent.

The upload affordance accepts only a ZIP archive named `*.reviewstack`, protocol `1.0`, no more than 10 MiB compressed, containing `manifest.json`, `agent-result.json`, and contiguous `commits/NNN.patch` members. The declared repository, PR, Base SHA, and Head SHA must exactly match the page target. Upload never implies success: the bundle remains quarantined until schema, member checksum, patch sequence, archive safety, patch application, and final-tree identity validation all pass.

### Errors

- GitHub authorization expired.
- GitHub rate limited.
- PR content unavailable.
- Bundle unsafe.
- Schema version unsupported.
- Patch failed at commit N.
- Final tree mismatch.
- Agent task expired.
- Stack changed while an action was submitted.

Error messages include a stable error code and next step. Technical diagnostics are expandable rather than shown by default.

## 22. Keyboard behavior

- `j` / `k`: next/previous Reframed Commit.
- `]` / `[`: next/previous file.
- `n` / `p`: next/previous hunk.
- `f`: toggle file tree.
- `c`: open Review Direction draft for selected commit.
- `o`: open Original Diff at current location.
- `?`: shortcut help.

Approval shortcuts require an explicit confirmation key sequence and are disabled inside text inputs.

## 23. Component inventory

Core reusable components:

- `PrContextBar`
- `ReviewRoundTabs`
- `StackRevisionSwitcher`
- `ReviewProgressSummary`
- `ReframedCommitList`
- `ReframedCommitRow`
- `ReviewLevelBadge`
- `RiskBadge`
- `DiffViewer`
- `ChangedFileTree`
- `CommitContextPanel`
- `AgentCheckCard`
- `ReviewDirectionCard`
- `EvidenceReference`
- `StackComparisonTable`
- `AgentTaskDialog`
- `BundleUploadDropzone`
- `ValidationDiagnostics`
- `StaleRoundBanner`
- `PermissionBoundary`

Keep domain state outside presentation components. Route loaders or query hooks own server state; local components own transient selection and panel sizing.

For every custom component, the implementation PR must state which Primer components and tokens it composes. A custom component that duplicates an available Primer component should be rejected during review.

## 24. UI telemetry

Collect product metrics without storing extra source code:

- Time from opening stack to first decision.
- Number of high-level units reviewed.
- Number of low-level units escalated.
- Stack comparison filters used.
- Review Direction count and resolution time.
- Agent task success/failure by protocol version, not source content.
- Original Diff fallback frequency.

Do not record raw code, comment drafts, or diff contents in analytics events.

## 25. UI acceptance scenarios

1. Senior opens a 12-unit stack and sees only 3 high/uncertain units plus 1 escalation in Senior Mode.
2. A low-level passed unit says `Agent checked`, not `Approved`.
3. A new PR SHA creates a visible new round tab while the old round remains accessible.
4. Comparison view isolates two changed units and one new unit while hiding nine unchanged units.
5. Reviewer creates one Direction with evidence across three files.
6. Owner reads a clean proposal diff without seeing synthetic-stack reconstruction noise.
7. Invalid uploaded bundle never reaches the Review Stack screen and supplies repair diagnostics.
8. Loss of repository access blocks cached source display on the next request.
9. Original Diff maps every hunk back to its owning Reframed Commit for a verified stack.
10. At 1180 px width, all primary review actions remain accessible without horizontal page scrolling outside the code diff.
