# Parallel work board

**Baseline:** `630ed6015e59511ceaa91cb7a6245dd9705e447c`

**Active slice:** Slice 2 — GitHub connection and immutable rounds

| Lane | Branch | Worktree | Brief | State |
| --- | --- | --- | --- | --- |
| Codex backend/security | `codex/slice2-backend` | `../RephrasePR-worktrees/codex-s2-backend` | `tasks/codex-s2-backend.md` | Ready |
| Gemini product UI | `gemini/slice2-ui` | `../RephrasePR-worktrees/gemini-s2-ui` | `tasks/gemini-s2-ui.md` | Ready |
| Integration | `main` | primary checkout | `tasks/integrate-slice2.md` | Blocked on both handoffs |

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
