# Slice 0 design: repository and quality foundation

## Outcome

The application starts with `npm run dev` and presents a realistic fixture PR workspace without GitHub, PostgreSQL, object storage, or queue services running. The fixture path exercises the same domain-facing interfaces that later adapters will implement.

## Decisions for this slice

- Use Next.js App Router and TypeScript for the web application.
- Use Primer React, Primer primitives, and Octicons for the product shell.
- Keep fixture records in a typed repository adapter; React components never import persistence details.
- Define the first PostgreSQL/Prisma model now, but do not require a database in fixture mode.
- Define content-addressed object storage and background-job ports. Local adapters are development infrastructure, not public product behavior.
- Keep the fixture workspace read-only. Buttons that belong to later slices explain their future action instead of pretending to mutate state.

## Runtime boundaries

```mermaid
flowchart LR
    Browser --> Next[Next.js application]
    Next --> Repo[Workspace repository port]
    Repo --> Fixture[Fixture adapter]
    Next -. later .-> Prisma[Prisma/PostgreSQL adapter]
    Next -. later .-> Objects[Object storage adapter]
    Next -. later .-> Jobs[Persistent job queue]
```

## Primer composition notes

- `AppShell` composes Primer `Box`, `Button`, `IconButton`, `TextInput`, and `Avatar`.
- `ReviewLevelBadge` composes Primer `Label` with semantic Primer tokens.
- `ReframedCommitRow` composes Primer `Box`, `Label`, and `Octicon`; it retains native button keyboard semantics.
- The three-pane workspace uses semantic landmarks and Primer tokens because no single Primer component owns this domain layout.

## Slice boundary

This slice does not parse `.reviewstack` files, execute Git, connect to GitHub, authenticate users, or persist review actions. Those belong to later slices and require their own threat model and acceptance gate.
