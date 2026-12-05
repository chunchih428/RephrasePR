# Optional Docker fixture preview

For personal Linux use, start with [native Linux setup](linux-local.md). It needs
only Node.js 22 and Git and avoids container services. Use this optional image path
when reproducibility and restricted worker networking justify Docker's overhead.

This path runs only the synthetic fixture demonstration behind localhost/SSH
access. It needs no database, GitHub App, or model credential. It is an explicit
`preview` target; the default production image continues to return a non-cacheable
503 until production release gates are complete.

## Requirements and commands

Use Node.js 22 and Docker Engine/Desktop 28+ with the Compose plugin supporting
`up --wait`. Docker builds generate the Prisma client inside Linux, so Windows
generated clients and local environment files never enter the image. Use a build
machine with sufficient memory; do not compile on the previously discussed 1 GB
host without a capacity assessment. No host provisioning is part of these scripts.

```sh
git clone https://github.com/chunchih428/RephrasePR.git
cd RephrasePR
npm run preview:up
```

The wrapper refuses a dirty checkout and labels/tags the image with the exact
commit SHA. It uses the pinned Node image and locked dependencies. No local dependency
installation (`npm ci`) is needed for this wrapper, which uses only Node built-ins.

Open <http://localhost:3000>, choose **Upload result**, and upload the dialog's
example or `fixtures/valid.reviewstack`. The worker independently verifies the
archive, patches, and final Git tree before the workspace can render.

```sh
npm run smoke:fixture
docker compose --project-name review-stack-preview --file ops/single-host/compose.preview.yaml ps
npm run preview:down
```

`preview:down` retains the named data volume. Starting again or restarting the
container preserves verified artifacts. To update, stop the preview, fast-forward
the checkout to the desired verified commit, and run `preview:up` again. Do not
use this volume for real private source. Deleting it permanently removes all
preview artifacts; the wrapper never deletes it automatically.

## Remote host access

Run the same commands on a suitable Docker host, then open an authenticated SSH
tunnel from your workstation:

```sh
ssh -N -L 3000:127.0.0.1:3000 USER@YOUR_HOST
```

Open <http://localhost:3000> on the workstation. Port 3000 must be free locally and
on the host. Keep this exact browser origin: the preview config explicitly allows
`http://localhost:3000`, not arbitrary Host or forwarded headers. Do not publish
port 3000 to the internet or replace the loopback binding. SSH authentication is
the access control for this fixture-only preview.

The web container runs as UID/GID 1000, drops all capabilities, has a read-only root,
bounded temporary storage, CPU/memory/PID limits, a persistent named data volume,
and an internal Docker network with no external egress. A separate, resource-limited
TCP relay publishes only host loopback and forwards exclusively to `web:3000`.
It connects to an ingress network as well as the internal network; web/workers
never join that ingress network. This avoids the unsupported direct port mapping
on an internal-only container without granting web/worker egress. The relay does
not parse requests, select destinations from Host/URLs, or log payloads. It is not
a production TLS/authentication edge. Hosted agents, fixture
identity/task APIs, and GitHub modes are disabled. The fixture upload worker is
included explicitly; it does not receive secrets or network access.

## Optional local database development

The demo needs no database. For the separate development persistence path, create
a disposable PostgreSQL database and configure `.env` from `.env.example`, with
both `DATABASE_URL` and `DIRECT_URL`. Never put database credentials in Git or
the Docker build context.

```sh
npm ci --legacy-peer-deps
npm run db:migrate
npm run db:check
```

`db:migrate` applies the committed initial schema to an empty database; `db:check`
must report no difference. For an existing schema, first compare it and back it
up. Only after independently confirming that it exactly matches the baseline may
an operator mark that migration applied with Prisma's baseline procedure. Do not
blindly run the initial CREATE TABLE migration against an existing populated
database. The scripts do not modify or baseline any existing hosted database.

## Production remains a separate gate

`ops/single-host/Dockerfile` defaults to the blocked `production` target; only
`--target fixture-preview` enables this restricted demonstration. The private
packaging Compose file is also blocked. A successful container test does not
enable production identity, repository authorization, encrypted storage, isolated
multi-tenant workers, or hosted model egress. Complete the
[verification matrix](verification.md), [production readiness](../production-readiness.md),
and [exact-release security checklist](../security/pre-production-security-test.md)
before public application traffic. No production deployment or external port is
opened by this work.
