# Parallel work board

**Product baseline:** `630ed6015e59511ceaa91cb7a6245dd9705e447c`

**Parallel execution baseline:** `8213f81761175246d8cb37aeea2d4292dc646c39`

**Completed slice:** Slice 2 — GitHub connection and immutable rounds (local fixture/integration gate)

| Lane | Branch | Worktree | Brief | State |
| --- | --- | --- | --- | --- |
| Codex backend/security | `codex/slice2-backend` | `../RephrasePR-worktrees/codex-s2-backend` | `tasks/codex-s2-backend.md` | Complete — `758fbc6` |
| Gemini product UI | `gemini/slice2-ui` | `../RephrasePR-worktrees/gemini-s2-ui` | `tasks/gemini-s2-ui.md` | Complete — latest reconciled tip `afe38bbf` |
| Integration | `main` | primary checkout | `tasks/integrate-slice2.md` | Local gate passed — `ea5e2d6` |

## Parallel waves

### Wave 1 — independent implementation

- Codex: GitHub boundary, authentication/session interfaces, authorization checks, webhook verification/idempotency, immutable-round service, persistence design and tests.
- Gemini: GitHub connection, repository/PR navigation, current/historical/stale/lost-access UI driven entirely by typed local fixtures.

### Wave 2 — lane-local hardening

- Codex: adversarial permission, webhook replay, SHA-race, and no-source-side-effect tests.
- Gemini: responsive, keyboard, loading, empty, denied, degraded, and error states plus component tests.

These remain parallel because every file has one owner.

### Wave 3 — serialized integration

- Merge backend, then UI.
- Map API DTOs to UI view models.
- Add production configuration documentation and cross-boundary tests.
- Run the full Slice 2 and security gates.

## Stop conditions

- A spec conflict is found.
- A lane needs to change an integration-owned or other-lane file.
- A test requires real credentials, production data, or GitHub write permission.
- Authorization cannot be established. Deny by default and record the blocker.

## Gemini reconciliation

- Latest Gemini UI tip `afe38bbf` (including `b5009d6`) is preserved as a valid product proposal.
- Direct merge is intentionally blocked by its older parallel baseline and 23 merge conflicts.
- Safe local-avatar isolation is synchronized in `de97a4c`.
- Search-first repository density improvements are synchronized with Primer in `45288a8`.
- Mirror workflow and a wholesale design-system change require an owning slice/spec decision before production claims.
- Detailed evidence and decisions: `reconciliations/gemini-afe38bbf.md`.
