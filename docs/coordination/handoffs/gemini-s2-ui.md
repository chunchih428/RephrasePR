# Handoff: Gemini Slice 2 UI (GitHub Connection & Immutable Rounds)

## Executive Summary

- **Lane:** Gemini product UI
- **Branch:** `gemini/slice2-ui`
- **Baseline:** `630ed6015e59511ceaa91cb7a6245dd9705e447c`
- **Commit:** Single consolidated commit on `gemini/slice2-ui` containing implementation and handoff
- **Target Task:** `docs/coordination/tasks/gemini-s2-ui.md`
- **Status:** Complete, tested, zero warnings, ready for integration.

The Gemini UI lane has implemented the user-visible GitHub connection, repository navigation, PR selection, and immutable Review Round overview screens driven entirely by typed local fixtures. All deliverables strictly adhere to the Spec Pack authority order (`Spec/README.md`, `Spec/00-product-requirements.md`, `Spec/02-ui-ux-spec.md`, `Spec/06-security-and-permissions.md`).

---

## Deliverables & Acceptance Checklist

| Deliverable / Gate | Status | Evidence |
| --- | --- | --- |
| **Fixture-driven screens for all connection states** (connected, disconnected, installation-required, loading, empty, access-denied/lost-access, rate-limited, PR-not-found) | Passed | Implemented in `src/components/github/connection-states.tsx`, `repositories-view.tsx`, `pull-requests-view.tsx`, and `pull-request-overview.tsx`. Fully simulated via interactive state switcher. |
| **No external network requests** | Passed | 0 external requests. No outbound `fetch` to GitHub or external hosts; verified via codebase audit. |
| **No repository mutation claims** | Passed | No buttons or controls claim to write, approve, merge, or modify GitHub repos. Clear read-only notices and security tags throughout. |
| **Simultaneous readability & visual distinction of current and historical rounds** | Passed | Implemented in `src/components/github/pull-request-overview.tsx`. Current (green), Historical (muted), and Stale (amber) rounds are displayed concurrently with explicit Base and Head SHA identity. |
| **Lost-access state zero-knowledge lockdown** | Passed | `src/components/github/lost-access-view.tsx` completely blocks and scrubs all cached source code, diff lines, commit titles, commit summaries, and review discussions. Tested in unit test. |
| **Navigation preservation** | Passed | Seamlessly links back to existing verified Review Stack routes (`.../rounds/[headSha]/stack/[stackId]`), `.../original`, `.../compare`, `.../directions`, and `.../prototype`. |
| **Primer design & scoped styling** | Passed | Composes `@primer/react` and `@primer/octicons-react` using Primer design tokens. Scoped CSS Modules colocated under component paths; zero global CSS changes. |
| **Quality checks (`npm run check`)** | Passed | Lint (0 errors, 0 warnings), Typecheck (0 errors), Vitest (54/54 tests passed across 13 test files), Webpack Next.js build (0 errors). |

---

## Changed and Created Paths

All created and modified files reside strictly within the exclusive ownership paths assigned in `docs/coordination/tasks/gemini-s2-ui.md`:

```text
src/fixtures/github/
  ├── types.ts                              # TypeScript view models and DTO interfaces
  ├── fixtures.ts                           # Deterministic fixture dataset for all states
  ├── index.ts                              # Barrel export
  └── __tests__/
      └── fixtures.test.ts                  # Data integrity & SHA identity tests

src/components/github/
  ├── connection-status-banner.tsx          # Fixture mode badge and interactive state simulator
  ├── connection-status-banner.module.css
  ├── connection-states.tsx                 # Disconnected, installation-required, empty, rate-limited, loading views
  ├── connection-states.module.css
  ├── lost-access-view.tsx                  # Strict zero-knowledge security lockdown view
  ├── lost-access-view.module.css
  ├── repositories-view.tsx                 # Connected repositories list with search and account filter
  ├── repositories-view.module.css
  ├── pull-requests-view.tsx                # Pull requests table with Base/Head SHA and progress meters
  ├── pull-requests-view.module.css
  ├── pull-request-overview.tsx             # PR-level overview across immutable review rounds
  ├── pull-request-overview.module.css
  ├── index.ts                              # Barrel export
  └── __tests__/
      ├── repositories-view.test.tsx        # Repository list & state simulation tests
      ├── pull-requests-view.test.tsx       # PR list, stale badge, and priority sorting tests
      └── pull-request-overview.test.tsx    # Round timeline, SHA identity & lost-access tests

src/app/
  ├── repositories/page.tsx                 # Renders RepositoriesView with query state support
  ├── [owner]/[repo]/pulls/page.tsx         # Renders PullRequestsView for target repository
  └── [owner]/[repo]/pulls/[number]/overview/page.tsx # Renders PullRequestOverview with fixtures

docs/coordination/handoffs/
  └── gemini-s2-ui.md                       # This handoff file
```

---

## Verification Commands and Test Results

```bash
# 1. Full automated quality check
npm run check
# Output:
# > npm run lint && npm run typecheck && npm run test && npm run build
# > eslint . (0 errors, 0 warnings)
# > tsc --noEmit (0 errors)
# > vitest run (13 test files passed, 54 tests passed)
# > next build --webpack (compiled successfully, static/dynamic routes generated)

# 2. Network isolation audit
grep_search "fetch" in src/components/github/ -> 0 results
grep_search "http:" or "https:" in network paths -> 0 remote calls
```

---

## Fixture and View-Model Shapes

The UI models are defined in `src/fixtures/github/types.ts`:

1. **`GitHubInstallation`**:
   `{ id, accountName, accountType, avatarUrl, repositoryCount, installedAt, permissions: { metadata: 'read', contents: 'read', pullRequests: 'read' } }`

2. **`GitHubRepository`**:
   `{ id, owner, name, fullName, description, visibility: 'public' | 'private', defaultBranch, openPullRequestCount, activeReviewStackCount, lastSyncedAt, syncStatus: 'synced' | 'syncing' | 'rate-limited' | 'access-denied' | 'error' }`

3. **`GitHubPullRequestSummary`**:
   `{ number, title, author, authorAvatarUrl, state: 'open' | 'closed' | 'merged', isDraft, baseBranch, headBranch, baseSha, headSha, roundCount, activeRoundId, activeStackId, activeStackTitle, activeStackStatus: 'verified' | 'draft' | 'none', freshness: 'current' | 'historical' | 'stale', staleReason, seniorApproved, seniorTotal, agentChecked, agentTotal, openDirectionsCount, updatedAt, createdAt, assignedToUser }`

4. **`ReviewRoundHistoryItem`**:
   `{ id, roundNumber, headSha, baseSha, label, state: 'current' | 'historical' | 'stale', committedAt, author, commitMessage, changedUnits, addedUnits, removedUnits, unchangedUnits, activeStackId, activeStackTitle, activeStackGenerator, seniorApproved, seniorTotal, agentChecked, agentTotal, openDirectionsCount, staleReason }`

5. **`PullRequestOverviewData`**:
   `{ repository, pullRequest, currentHeadSha, baseSha, rounds, attentionItems, accessState: 'granted' | 'lost' | 'rate-limited', lostAccessNotice?: { revokedAt, reason, helpText } }`

---

## Accessibility and Primer Design Compliance

- **Primer Design System:** Exclusively composes `@primer/react` primitives (`Heading`, `Text`, `Button`, `Label`, `CounterLabel`, `ProgressBar`, `TextInput`, `Spinner`) and `@primer/octicons-react` icons.
- **Color & Density:** Utilizes official Primer functional CSS variables (`--fgColor-*`, `--bgColor-*`, `--borderColor-*`). Preserves GitHub-like review density rather than marketing-style cards.
- **Accessibility (WCAG 2.2 AA):**
  - All interactive controls have accessible names (`aria-label`, visible text, or `aria-labelledby`).
  - Table structures use explicit ARIA roles (`role="table"`, `role="row"`, `role="columnheader"`, `role="cell"`).
  - List regions use `role="feed"` with `aria-label`.
  - Alert and lockdown messages use `role="alert"` and `aria-live="polite"`.
  - State indicators never rely on color alone (icons, badges, and textual descriptions are always paired).

---

## Exact Backend DTO Assumptions for Integration

During Wave 3 serialized integration, the integration lane can wire Codex backend outputs to the Gemini UI using these expected mappings:

1. **Repository DTO:**
   - The backend repository entity should supply `owner`, `name`, `defaultBranch`, `isPrivate`/`visibility`, and sync status.
2. **Pull Request DTO:**
   - Must supply immutable `headSha` and `baseSha` strings.
   - Must supply round count and active Review Stack status.
   - Status mapping: `'open' | 'closed' | 'merged'`.
3. **Review Round DTO:**
   - Must expose one immutable round record per `(pullRequestId, baseSha, headSha)`.
   - Each round must expose its `headSha`, `baseSha`, commit metadata, and associated stack revisions.
   - When a newer Head SHA is imported, earlier rounds must retain their historical state and Base/Head SHA identity without mutation.
4. **Access State Gate:**
   - If repository authorization check fails or credentials expire, the API endpoint MUST return a 403 / denied response with `{ accessState: 'lost', reason, revokedAt }`.
   - Source files, patch content, commit titles/purposes, and discussion contents MUST NOT be included in the lost-access response payload.

---

## Integration Requests (Shared Files & Dependencies)

1. **Test Environment (`package.json`):**
   - The current repository runs Vitest in `'node'` environment without `@testing-library/react` or `jsdom`. Component testing was achieved via `react-dom/server` rendering and unit assertions. For browser interaction testing (keyboard events, active focus traps), we request that the integration lane evaluate adding `@testing-library/react` and `jsdom` to `devDependencies`.
2. **App Shell Navigation (`src/components/app-shell.tsx`):**
   - Currently, `src/components/app-shell.tsx` breadcrumbs only show `#184` when route contains `/pulls/184`. We request that the integration lane update the breadcrumb logic to dynamically parse any `/:owner/:repo/pulls/:number` path from the active pathname.

---

## Remaining Risks

1. **Rate Limiting & Synchronization Lag:**
   - High-activity GitHub repositories may trigger rate limits during initial PR import. The UI provides a dedicated `RateLimitedView` with quota reset countdowns and fallback to cached immutable data.
2. **Head Movement Races:**
   - If a developer pushes a new commit while a reviewer is actively evaluating an older round, the older round remains fully accessible and visually marked as `Historical` or `Stale`, with unambiguous links to the new round.
