# RephrasePR / Review Stack

Turn a large pull request into focused, verifiable review decisions.

RephrasePR is the repository name; **Review Stack** is the product name used in the
code and specifications. It presents an existing GitHub PR as ordered semantic
commits, with the original diff alongside them. An agent proposes the grouping;
the validator independently applies every patch and requires the resulting Git
tree to match the original PR Head exactly.

**Status: active development.** Slices 0-3 passed their local fixture/integration
gates; Slice 4 review routing is in progress. This is a development snapshot, not
an approved production release. Automated verification and deployment status are
recorded in
[verification status](#verification-status).

## What it does

- Groups changes into Reframed Commits with classifications, review questions,
  and reader guidance.
- Validates portable `.reviewstack` bundles through archive/schema checks,
  checksums, sequential patch application, and final-tree identity verification.
- Shows the Review Stack, file tree, split/unified diffs, Original Diff, and Viewed
  state in a Primer-based workspace.
- Binds Review Rounds to exact Base/Head SHAs and preserves published revisions.
- Supports external agents through a shared protocol, CLI, and
  [reference generator skill](skills/review-stack-generator/SKILL.md).
- Includes local public-GitHub discovery, optional PostgreSQL persistence, and an
  opt-in Gemini generation experiment. These are development paths, not production
  authentication or repository authorization.

Generation and validation do not push source commits, change the GitHub PR, or
create staged PRs. Agent Check evidence remains separate from human approval.

## Quick start

Requirements: **Node.js 22**, **npm 10 or newer**, and **Git on `PATH`**. Node.js 22
is the CI version. The current dependency graph requires `--legacy-peer-deps`.

```sh
git clone https://github.com/chunchih428/RephrasePR.git
cd RephrasePR
npm run local:setup
npm run local
```

`npm run local:setup` combines locked installation, private
fixture configuration, and the build. Then run `npm run local`. This is the primary
Linux path: one optimized Node process and on-demand validation workers, with no
Docker, Redis, or background queue service. Use `npm run local:dev` when editing code.
See [native Linux setup](docs/deployment/linux-local.md) for OS/Node installation,
configuration, updating, and optional database setup.

Open <http://localhost:3000>. Use `localhost` consistently for the browser and CLI:
the upload boundary compares the exact Origin with the configured application origin.
No GitHub account, API key, PostgreSQL server, or object
storage service is required for the fixture demo. Installation generates the
Prisma client automatically; generation does not create or connect to a database.
Keep this development server on a trusted local machine.

### Try the verified fixture workflow

1. On the dashboard, choose **Upload result**.
2. Download the example bundle in the dialog, or select
   [`fixtures/valid.reviewstack`](fixtures/valid.reviewstack).
3. Upload the bundle and wait for validation.
4. Open the verified result to inspect its commits, files, guidance, and Original
   Diff. Invalid archives, patches, and tree mismatches never become reviewable.

The archive is quarantined under ignored `.data/` and checked by a separate local
worker using disposable Git state. The example is synthetic test data, even where
fixture UI labels describe a repository as private. Illustrative dashboard and
repository states are not evidence of a live GitHub installation.

Regenerate the deterministic Git/bundle fixtures with:

```sh
npm run fixture:build
```

See [fixture documentation](fixtures/README.md). Keep `.data/` private: subsequent
local work can contain source, patches, and review evidence. Some task state is
in memory and is lost when the development server restarts.

## Local configuration

For an isolated Docker fixture preview, run `npm run preview:up` from a clean
checkout on a machine with Node.js 22 and Docker Engine 28+ with Compose. Open
<http://localhost:3000>; stop with `npm run preview:down`. No local `npm ci`,
database, GitHub credentials, or Gemini key is needed for this container path.
The image is tied to the checkout SHA. Web/worker containers are non-root,
read-only except bounded temporary/data storage, and have no external network
access. A separate fixed-destination relay publishes host loopback only. See the
[deployment quick start](docs/deployment/quick-start.md)
for remote SSH access, persistence, build requirements, and verification.

Defaults suffice for the fixture upload flow. For explicit configuration, copy
[`.env.example`](.env.example) to `.env` or `.env.local` and adjust it locally.
Next.js reads these files; Prisma CLI reads `.env`. The Review Stack CLI uses
process environment variables. Never commit real credentials.

| Variable | Purpose / default |
| --- | --- |
| `REVIEW_STACK_DEPLOYMENT_TIER` | Defaults to `local`. `staging` and `production` return `503 RELEASE_GATE_INCOMPLETE`. |
| `REVIEW_STACK_APP_ORIGIN` | Explicit browser origin for upload/origin checks; use `http://localhost:3000` locally. Forwarded Host headers never configure this value. |
| `REVIEW_STACK_GITHUB_MODE` | `fixture` for the local fixture boundary; `database` opts into local database persistence. |
| `REVIEW_STACK_AGENT_MODE` | `fixture` locally; `disabled` disables the fixture task broker. |
| `REVIEW_STACK_DATA_ROOT` | Local artifact/job directory; defaults to `.data`. |
| `DATABASE_URL` | PostgreSQL URL for optional database-backed paths. |
| `DIRECT_URL` | Direct PostgreSQL URL for Prisma migrations; also used by the development client when configured. |
| `GITHUB_TOKEN` / `GH_TOKEN` | Optional server-side GitHub API credential. Some import/discovery paths otherwise try local `gh auth token`. |
| `REVIEW_STACK_HOSTED_AGENT_MODE` | Defaults to `disabled`; `gemini` enables the local experiment when a key is present. |
| `GEMINI_API_KEY` | Server-only credential for that experiment; keep it in private local configuration. |
| `REVIEW_STACK_GEMINI_MODEL` | Model identifier configured in `.env.example`; availability depends on your provider account. |
| `REVIEW_STACK_GEMINI_FALLBACK_MODELS` | Comma-separated fallback models; an empty value disables fallbacks. |
| `REVIEW_STACK_API_BASE` | CLI API origin; defaults to `http://127.0.0.1:3000`. Remote origins must use HTTPS. |
| `REVIEW_STACK_CREDENTIAL_FILE` | Explicit absolute path to a private CLI token file outside the repository. |

Fixture GitHub and Agent Task boundaries require the `local` tier. The dedicated
`npm run local` launcher enables them in the optimized build, binds `127.0.0.1`,
and validates the loopback origin. Raw `npm start` leaves compiled fixture APIs
disabled. The launcher refuses staging/production configuration. See
[ADR-009](Spec/adr/009-compiled-local-runtime.md).

### Optional local PostgreSQL

Use a dedicated development database. Configure both database URLs in `.env`,
then apply the checked-in migrations:

```sh
npm run db:generate
npm run db:migrate
npm run db:check
```

Set `REVIEW_STACK_GITHUB_MODE=database` for local persistence. The optional
`npx tsx prisma/seed.ts` script writes demonstration data to the configured database;
it is not an import of current GitHub state. Never run it against production.
Local adapters do not satisfy production authorization, backup, or storage gates.

### Optional local Gemini experiment

Set `REVIEW_STACK_HOSTED_AGENT_MODE=gemini` and a private server-side
`GEMINI_API_KEY`, configure the optional PostgreSQL persistence path above, keep
the deployment tier `local`, and restart the local server.
This sends the exact public PR diff and task metadata to Gemini and may incur
provider charges. Use only public source you are authorized to send. Private-source
hosted execution is not supported; the experiment is disabled outside the local tier.

The worker derives patches from repository objects and uses the shared validator.
A generated result is a verified draft, not automatic human approval or activation.
See [ADR-004](Spec/adr/004-local-hosted-agent-provider.md) and the
[architecture decisions](Spec/adr/) for segment grouping and guide degradation.

## External-agent CLI

Start the development server and create a generation task in the UI to obtain an
actual task ID. Illustrative waiting-task pages are not issued tasks. The current
UI does not hand off a scoped token. The task-creation API returns one in the
`Review-Stack-Task-Token` response header; see the agent API contract. For the
synthetic local demo only, tasks also accept the checked-in fixture session
credential `fixture-session-reviewer` as `REVIEW_STACK_TASK_TOKEN`. This is test
data, not GitHub authentication, and must never authorize real private source.
The reference skill describes how to produce `agent-result.json` and ordered
patches; the CLI packages and validates that output.

Configure authentication in your shell. These examples assume a task credential
is already present in `REVIEW_STACK_TASK_TOKEN`; do not paste credentials into
command arguments or shell history.

POSIX shell:

```sh
export REVIEW_STACK_API_BASE=http://localhost:3000
export REVIEW_STACK_CREDENTIAL_FILE="$HOME/.config/review-stack/task-token"
printf '%s\n' "$REVIEW_STACK_TASK_TOKEN" | npm run reviewstack -- auth login --token-stdin
```

PowerShell:

```powershell
$env:REVIEW_STACK_API_BASE = 'http://localhost:3000'
$env:REVIEW_STACK_CREDENTIAL_FILE = Join-Path $env:LOCALAPPDATA 'ReviewStack/task-token'
$env:REVIEW_STACK_TASK_TOKEN | npm run reviewstack -- auth login --token-stdin
```

Replace `TASK_ID`, `./generated-stack`, and `/absolute/path/to/repository` with your
actual task, producer output directory, and authorized local checkout:

```sh
npm run reviewstack -- task pull TASK_ID --output task.json
npm run reviewstack -- stack pack ./generated-stack --task task.json --output result.reviewstack
npm run reviewstack -- stack validate result.reviewstack --task task.json --repository /absolute/path/to/repository
npm run reviewstack -- stack push result.reviewstack --task-id TASK_ID
npm run reviewstack -- task status TASK_ID
```

`stack validate` uses disposable Git state and requires every patch to reconstruct
the task's Original Head tree. Add `--json-output` for machine-readable results.
Credentials are accepted through stdin only. File-based credential storage is an
explicit local fallback; protect its directory with appropriate OS permissions.
Do not commit token files or task outputs containing private source.

See the [Slice 3 design](docs/design/slice-3.md), [agent schemas](schemas/agent/v1/),
and [bundle schemas](schemas/reviewstack/v1/) for the interoperability contract.

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm run local:setup` | Install locked dependencies, preserve/create private local config, and build; no database mutations. |
| `npm run local` | Run the optimized local app on loopback. |
| `npm run local:dev` | Run the same local boundary with the development compiler. |
| `npm run local:verify` | Linux-only upload/worker and scoped task smoke; browser enabled in CI. |
| `npm run dev` | Start the local Next.js development server with webpack. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Run strict TypeScript checks. |
| `npm test` | Run Vitest tests. Database integration tests are opt-in. |
| `npm run test:coverage` | Run tests with V8 coverage and enforce global/domain/security/auth coverage floors. |
| `npm run test:database` | Require explicitly configured disposable PostgreSQL URLs and run database integration tests. |
| `npm run test:e2e` | Run Chromium fixture upload against a running local app; install its browser with `npx playwright install chromium`. |
| `npm run build` | Build the Next.js application. |
| `npm start` | Start a built application; development fixture auth/task endpoints are disabled. |
| `npm run check` | Run lint, type checking, tests with coverage, then build; stops on failure. |
| `npm run security:deps` | Audit production and development dependencies. |
| `npm run security:baseline` | Run security regression tests. |
| `npm run security:check` | Run dependency audit, then security regression tests. |
| `npm run release:check` | Run functional and security checks together. |

CI uses Ubuntu, Node.js 22, and a fresh PostgreSQL 16 service. It applies migrations,
rejects schema drift, runs all Vitest tests (including database integration),
enforces coverage floors, builds, and audits dependencies. It also scans Git
history, builds/scans Linux images, checks the production release boundary, and
tests the fixture worker, browser upload, and persistence after container restart.
Coverage and image scan reports are retained as workflow artifacts. See the
[verification matrix](docs/deployment/verification.md) for scope and remaining
manual gates. For local database tests, set both database URLs explicitly and use
`npm run test:database`; tests write/delete synthetic rows. Default local test runs
skip the explicitly opt-in database suite.

### Verification status

The earlier [publication-preparation record](docs/coordination/handoffs/publication-preparation-2026-12-05.md)
records the failures found before remediation. The review-policy calculation now
keeps Senior scope separate from total human approval, and Agent evidence never
counts as approval. Next.js/tooling and affected transitive dependencies were
updated. Current results and any remaining gaps are in the
[deployment verification record](docs/deployment/verification.md) and the workflow
for the exact commit. A green automated pipeline does not approve production
authentication, private-source handling, or the manual release checklist.

## Architecture and repository map

The Next.js App Router application uses React, TypeScript, Primer components and
tokens, Prisma/PostgreSQL for optional persistence, and separate local workers for
validation and experimental hosted generation. Domain rules live outside UI
components. JSON Schemas define portable task and bundle contracts.

| Path | Contents |
| --- | --- |
| [`Spec/`](Spec/README.md) | Authoritative product, architecture, protocol, security, and delivery specifications. |
| [`Spec/adr/`](Spec/adr/) | Architectural decisions and experiment boundaries. |
| [`src/app/`](src/app/) | App Router pages, server actions, and HTTP endpoints. |
| [`src/components/`](src/components/) | Primer-composed UI. |
| [`src/domain/`](src/domain/) | Review concepts, routing, progress, and invariants. |
| [`src/server/`](src/server/) | Authorization boundaries, GitHub adapters, persistence, agents, and validation. |
| [`src/cli/`](src/cli/) | External-agent task and bundle CLI. |
| [`src/fixtures/`](src/fixtures/) / [`fixtures/`](fixtures/) | Synthetic UI data and deterministic Git/bundle examples. |
| [`schemas/`](schemas/) | Versioned JSON Schemas and API contracts. |
| [`prisma/`](prisma/) | PostgreSQL schema, migrations, and optional demo seed. |
| [`scripts/`](scripts/) | Fixture generation, workers, and release-boundary checks. |
| [`skills/`](skills/) | Reference external-agent skill. |
| [`docs/design/`](docs/design/) | Slice implementation decisions. |
| [`docs/coordination/`](docs/coordination/) | Integration briefs, decisions, and historical handoffs. |
| [`ops/`](ops/) / [`docs/deployment/`](docs/deployment/) | Dependency adapter, packaging experiments, and deployment plans. |

## Scope, contributions, and security

Read [AGENTS.md](AGENTS.md) and [the spec authority order](Spec/README.md) before
changing behavior. Implement the [delivery plan](Spec/07-implementation-plan.md)
one vertical slice at a time. Slices 5-8 (incremental comparison, structured Review
Directions, Alternative Proposal, and Staged PR Prototype) are planned work;
illustrative routes are not completed features.

Preserve final-tree identity, immutable published rounds/revisions, read-only
GitHub integration, and provider neutrality. Prefer Primer components and tokens,
keep domain data out of UI components, and submit focused pull requests with
verification evidence and unresolved limitations.

For vulnerability reports, follow [SECURITY.md](SECURITY.md); do not put sensitive
details or credentials in public issues. Production requires current repository
authorization, secure identity/secrets, durable encrypted storage/jobs, isolated
Git workers, operational recovery evidence, and the exact-release
[pre-production security test](docs/security/pre-production-security-test.md).
See [production readiness](docs/production-readiness.md) and the
[single-host deployment plan](docs/deployment/single-host-plan.md).
The Docker/Compose files are blocked packaging candidates, not public deployment
instructions. Keep the runtime release guard enabled.

## License

Project code is available under the [MIT License](LICENSE). Third-party
dependencies retain their respective licenses.
