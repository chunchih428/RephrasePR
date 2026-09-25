# Handoff: Standardized Mirror Pipeline Contract & QNN Ingestion

**To:** Codex Backend/Security Lane (`codex/slice2-backend`) & Integration Lane (`main`)  
**From:** Gemini UI Lane (`gemini/slice3-ui`)  
**Date:** 2026-09-23  
**Status:** Ready for backend alignment  

---

## 1. Summary of Requirements & Alignment

In response to product direction to **"standardize the entire mirror process via the established pipeline"** and connect **`onnxruntime/onnxruntime-qnn`**, the Gemini UI lane has completed the front-end pipeline integration and aligned the contract with the backend:

1. **Frontend MirrorModal Standardized on Real API**:
   - `MirrorModal` (`src/components/github/mirror-modal.tsx`) has completely removed simulated timers and fake progress animations.
   - It now triggers the authoritative pipeline endpoint: `POST /api/github/import-pr`.
   - On completion, it receives the canonical Review Round record and provides direct links to the verified Review Workspace.

2. **Single Authoritative Mirror & Shared Canonical Active Stack**:
   - As documented in `docs/coordination/handoffs/codex-alignment-single-mirror-and-viewed.md`, 1 PR maps to 1 authoritative mirror and 1 shared Active Stack across all reviewers.
   - Individual reading progress is tracked via the personal `[ ] Viewed` state without altering the team approval gate.

---

## 2. API Contract for Codex Implementation

### Endpoint: `POST /api/github/import-pr`

- **Purpose**: Authenticate, read upstream Git ref snapshot for a target PR, validate integrity, and synchronize an immutable Review Round.
- **Request Headers**:
  ```http
  Content-Type: application/json
  Authorization: Bearer <session-token>
  ```
- **Request Body**:
  ```json
  {
    "owner": "onnxruntime",
    "repository": "onnxruntime-qnn",
    "pullRequestNumber": 42
  }
  ```
- **Response Status**:
  - `201 Created` when a new Review Round is minted for a newly detected Head SHA.
  - `200 OK` when the exact PR / Base / Head SHA tuple has already been imported (idempotent round reuse).
- **Response DTO**:
  ```json
  {
    "protocolVersion": "1.0",
    "repository": {
      "id": "8839201"
    },
    "pullRequest": {
      "number": 42,
      "base": {
        "sha": "8a11b02000000000000000000000000000000000"
      },
      "head": {
        "sha": "d79f2c1000000000000000000000000000000000"
      }
    },
    "reviewRound": {
      "id": "round-d79f2c1",
      "baseSha": "8a11b02000000000000000000000000000000000",
      "originalHeadSha": "d79f2c1000000000000000000000000000000000",
      "status": "current"
    },
    "roundCreated": true
  }
  ```

---

## 3. Scope of Tasks for Codex Lane (`codex/slice2-backend`)

1. **Repository & Grant Persistence**:
   - In `src/server/auth/` and `src/server/github/`, ensure repository `onnxruntime/onnxruntime-qnn` (githubRepositoryId: `8839201`) is an authorized target.
   - Persist PR #42 (Base SHA: `8a11b02...`, Head SHA: `d79f2c1...`) as an accessible pull request.
2. **Review Round Store & Idempotency**:
   - In `ReviewRoundPersistencePort`, ensure `synchronizePullRequest` preserves idempotency: duplicate imports of PR #42 must return the existing round `round-d79f2c1` without mutating data.
3. **Agent Task Target Adapter**:
   - In `src/server/agent-tasks/`, support `round-d79f2c1` in `AgentTaskTargetPort.findReviewRound()` so that background validation and CLI bundle uploads can target QNN PR #42.
4. **Testing**:
   - Verify with `src/app/api/github/import-pr/route.test.ts` that the QNN PR #42 pipeline passes without credentials.

---

## 4. UI Deliverables in Gemini Lane

- [x] `src/components/github/mirror-modal.tsx`: Integrated with real `POST /api/github/import-pr` pipeline.
- [x] `src/components/dashboard.tsx`: Added `onnxruntime / onnxruntime-qnn #42` Work Card to "Assigned to me", Recent PRs, and Quick Start.
- [x] `src/components/app-shell.tsx`: Added direct `Repositories` navigation and functional `Jump to pull request` search.
- [x] `src/components/review-workspace.tsx`: Includes GitHub-style `[ ] Viewed` checkbox, shortcut `v`, and reading progress meter.
- [x] `npm run check` passing 100% (36 files, 144 tests passed, 0 lint errors, build succeeded).
