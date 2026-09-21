# Gemini CLI project context

@./AGENTS.md

## Required startup

1. Read `Spec/README.md` and follow its authority order.
2. Read `docs/coordination/BOARD.md`.
3. Read only the task brief assigned to the current Gemini worktree.
4. Confirm the current branch and that `git status --short` is clean before editing.

## Collaboration rules

- Use the dedicated Gemini worktree; never edit the primary checkout or the Codex worktree.
- Stay inside the ownership paths in the assigned task brief.
- Do not change dependencies, schemas, shared global CSS, API routes, or root coordination files unless the brief explicitly assigns them.
- Keep fixture and view-model data outside presentation components.
- Finish with a focused commit and the handoff file requested by the brief. Do not merge to `main`.
