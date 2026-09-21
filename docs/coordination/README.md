# Local parallel-agent workflow

This directory coordinates local Codex and Gemini CLI work without sharing a writable checkout.

## Operating model

- `main` is the integration checkout and stays idle while the two implementation lanes run.
- `codex/slice2-backend` owns the backend/security lane.
- `gemini/slice2-ui` owns the fixture-driven UI lane.
- Every lane starts from the same coordination commit.
- Agents commit to their own branch and write a distinct handoff file. They never merge each other.
- The integration lane merges backend first, UI second, then performs only the cross-lane adapter work.

## Session startup

Start a new agent session from the assigned worktree so its instruction chain is rebuilt for that checkout.

```powershell
cd C:\Users\jerry\Projects\RephrasePR-worktrees\codex-s2-backend
codex
```

```powershell
cd C:\Users\jerry\Projects\RephrasePR-worktrees\gemini-s2-ui
gemini
```

Give each agent this prompt:

```text
Read AGENTS.md, docs/coordination/BOARD.md, and your assigned task brief. Implement only that brief, respect its ownership boundary, run its checks, commit the result, and write the required handoff. Do not merge or modify the other lane.
```

## Shared-file rule

The following are integration-owned unless a brief says otherwise:

- `AGENTS.md`, `GEMINI.md`, and `docs/coordination/**` except the lane's own handoff file.
- `README.md`, `SECURITY.md`, and `Spec/**`.
- `src/domain/**`, `src/app/globals.css`, CI files, and root configuration.

If a lane needs one of these changed, it records an exact request in its handoff. This keeps both implementation branches mergeable without informal conflict resolution.

## Integration policy

1. Require a clean main checkout and completed handoffs.
2. Review each lane diff against its ownership list.
3. Merge `codex/slice2-backend` first.
4. Merge `gemini/slice2-ui` second.
5. Add adapters between backend DTOs and UI view models in a dedicated integration commit.
6. Run `npm run release:check` and the Slice 2 gate tests.
7. Do not mark Slice 2 complete until a new Head SHA creates a new immutable round and earlier rounds remain unchanged.
