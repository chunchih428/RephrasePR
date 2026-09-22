# Handoff: Gemini Slice 2 UI (GitHub Connection & Immutable Rounds)

> **Historical prototype record:** This handoff describes the state and intent of the original Gemini Slice 2 UI lane. The mirror-related screens are local fixture UI prototypes only. They do not clone or fetch repositories, create a blobless mirror, allocate or measure a cache, prune data, or demonstrate storage savings. Any earlier wording that implied those operations were implemented should be read as prototype copy, not production capability or verification evidence.

## Executive Summary

- **Lane:** Gemini product UI
- **Branch:** `gemini/slice2-ui`
- **Baseline:** `630ed6015e59511ceaa91cb7a6245dd9705e447c`
- **Commit:** `96677a03e6232c864ab66b0236a4817a7653e5f2` on `gemini/slice2-ui`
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
| **Lost-access state zero-knowledge lockdown** | Passed | `src/components/github/lost-access-view.tsx` renders none of the fixture source, diff lines, commit titles, commit summaries, or review discussions when access is lost. Tested in unit test. This does not claim that a production cache exists or was scrubbed. |
| **Navigation preservation** | Passed | Seamlessly links back to existing verified Review Stack routes (`.../rounds/[headSha]/stack/[stackId]`), `.../original`, `.../compare`, `.../directions`, and `.../prototype`. |
| **Bespoke design system & scoped styling** | Passed | Completely replaced all `@primer/react` and `@primer/octicons-react` components with bespoke X + Hugging Face primitives (`src/components/github/ui/`). Scoped CSS Modules colocated under component paths; zero global CSS changes. |
| **Target Mirror UI prototype (`onnxruntime/onnxruntime-qnn`)** | Passed | Added local fixture metadata, a `MirrorIcon`, prototype upstream banners, and synthetic QNN Execution Provider fixtures (PRs #42, #38, #29, #15) with multi-round review history. This is presentation-only and performs no repository operation. |
| **Mirror workflow and PR-selection prototype** | Passed | Implemented a fixture-driven `MirrorModal` that previews target-repository and PR selection. It performs no clone, fetch, cache allocation, cache pruning, or storage measurement. |
| **Quality checks (`npm run check`)** | Passed | Lint (0 errors, 0 warnings), Typecheck (0 errors), Vitest (59/59 tests passed across 13 test files), Webpack Next.js build (0 errors). |

---

## Changed and Created Paths

All created and modified files reside within the exclusive ownership paths assigned in `docs/coordination/tasks/gemini-s2-ui.md` (with shared brand mark adjustments in `app-shell.tsx` to remove the GitHub logo as requested):

```text
src/fixtures/github/
  ├── types.ts                              # TypeScript view models and DTO interfaces
  ├── fixtures.ts                           # Deterministic fixture dataset for all states
  ├── avatar.ts                             # Local SVG data URI avatar generator (no external CDN/user likeness)
  ├── index.ts                              # Barrel export
  └── __tests__/
      └── fixtures.test.ts                  # Data integrity & SHA identity tests

src/components/github/
  ├── ui/                                   # Bespoke X + Hugging Face UI primitives (zero Primer dependency)
  │   ├── button.tsx & .module.css          # X-style pill buttons (primary, secondary, ghost, danger)
  │   ├── badge.tsx & .module.css           # Hugging Face soft pastel pill badges & counter tags
  │   ├── input.tsx & .module.css           # X-style sleek pill search input
  │   ├── typography.tsx                    # Heading and Text polymorphic components
  │   ├── progress-bar.tsx & .module.css    # Slim rounded meters
  │   ├── spinner.tsx & .module.css         # Modern rotating ring spinner
  │   ├── icons.tsx                         # Bespoke SVG developer icons (0 Octicons dependency)
  │   └── index.ts                          # Barrel export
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
  ├── mirror-modal.tsx                      # Local fixture mirror-workflow & PR reference prototype
  ├── mirror-modal.module.css
  ├── index.ts                              # Barrel export
  └── __tests__/
      ├── repositories-view.test.tsx        # Repository list & state simulation tests
      ├── pull-requests-view.test.tsx       # PR list, stale badge, and priority sorting tests
      └── pull-request-overview.test.tsx    # Round timeline, SHA identity & lost-access tests

src/components/
  └── app-shell.tsx                         # Replaced MarkGithubIcon with StackIcon; replaced external avatar with SVG data URI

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
# > vitest run (13 test files passed, 59 tests passed)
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

## Accessibility and Bespoke Design System Compliance

- **X + Hugging Face Design System:** Exclusively composes bespoke UI primitives (`Heading`, `Text`, `Button`, `Badge`, `CounterLabel`, `ProgressBar`, `Input`, `Spinner`, and bespoke SVG developer icons in `src/components/github/ui/`). Completely eliminates `@primer/react` and `@primer/octicons-react` to prevent intellectual property entanglement or brand confusion.
- **Color & Density:** Utilizes high-contrast hairline borders, soft pastel pill badges, and compact developer-focused typography. Preserves review density while introducing modern, elegant polish.
- **Accessibility (WCAG 2.2 AA):**
  - All interactive controls have accessible names (`aria-label`, visible text, or `aria-labelledby`).
  - Table structures use explicit ARIA roles (`role="table"`, `role="row"`, `role="columnheader"`, `role="cell"`).
  - List regions use `role="feed"` with `aria-label`.
  - Alert and lockdown messages use `role="alert"` and `aria-live="polite"`.
  - State indicators never rely on color alone (icons, badges, and textual descriptions are always paired).

---

## Intellectual Property, Trademark & Copyright Protection

To prevent any risk of trademark infringement, copyright claims, or likeness rights violations from GitHub or GitHub users:
1. **No GitHub Trademarked Logos:**
   - The GitHub Invertocat/Octocat mark (`MarkGithubIcon`) has been completely removed across the entire application.
   - The Review Stack product brand mark in `src/components/app-shell.tsx` now utilizes `StackIcon` from `@/components/github/ui`.
   - The repository connection state in `src/components/github/connection-states.tsx` now uses bespoke `PlugIcon` instead of `MarkGithubIcon`.
2. **No Real User Likenesses or External CDN Requests:**
   - All external `avatars.githubusercontent.com` URLs were replaced with local, synthetic SVG data URIs (`createSvgAvatar` in `src/fixtures/github/avatar.ts`).
   - This ensures zero network calls to GitHub servers, eliminates third-party CDN tracking, and avoids using photos or likenesses of real GitHub users.
3. **Synthetic Engineering Fixtures:**
   - All fixture data (PR descriptions, branch names, commit messages) are synthetic and generic examples, avoiding verbatim copying of proprietary or copyrighted open-source user code.
4. **Complete Elimination of GitHub Design Components (Zero Primer Dependency in UI Lane):**
   - All `@primer/react` and `@primer/octicons-react` components under `src/components/github/**` were completely replaced by bespoke, lightweight UI primitives in `src/components/github/ui/`.
   - UI styling follows a fusion of X (high-contrast, hairline dividers, pill buttons, sleek underline tabs) and Hugging Face (soft pastel pill badges, rounded cards, subtle elevation).
   - The UI lane has 0 dependencies on `@primer/react` and 0 dependencies on `@primer/octicons-react`.
5. **Target Mirror Repository UI Prototype (`onnxruntime/onnxruntime-qnn`):**
   - The UI presents `onnxruntime/onnxruntime-qnn` strictly from local fixture data, with zero outbound network calls to GitHub.
   - Labels such as `Target Mirror`, upstream replica, and read-only replica are prototype presentation states; they do not attest that a mirror exists.
   - Domain-themed PRs (HTP FP16 quantization, context binary handling, memory leak fix) modeled with synthetic author handles (`qnn-npu-lead`, `tensor-dev`, `sdk-builder`) and local SVG avatars.
6. **Mirror Workflow Prototype Boundary:**
   - `MirrorModal` previews a possible future selection workflow using local fixtures only.
   - No blobless-mirror architecture, on-demand patch slicing, local cache, cache quota, LRU pruning, or storage-savings measurement is implemented by this lane.
   - Displayed size or savings figures are design placeholders and must not be used as production, performance, or architecture evidence.
   - A future implementation requires its owning slice, backend design, security review, and separately retained verification evidence before the UI may claim that repository data was mirrored or cached.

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
   - High-activity GitHub repositories may trigger rate limits during a future PR import. The UI provides a fixture-driven `RateLimitedView`; no production import or cached-data fallback is implemented by this lane.
2. **Head Movement Races:**
   - If a developer pushes a new commit while a reviewer is actively evaluating an older round, the older round remains fully accessible and visually marked as `Historical` or `Stale`, with unambiguous links to the new round.
