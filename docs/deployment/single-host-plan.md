# Single-host deployment plan

> Public-copy note: `203.0.113.10` is a documentation placeholder, not the operator host. Replace it with your own address when following this plan.

Status: existing host prepared; public deployment remains blocked by the production release gate.
User-selected topology: one host, with a US$20/month starting budget.
Selected provider: Hetzner, reusing the user's existing CPX02 at `203.0.113.10`.
SSH access was verified and Docker installed. No new billable resources, resizing,
rebuilds, application deployment, or public application ports were created.
Domain registration and configuration are deferred at the user's request.
Deployment preparation now takes priority over further Slice 4 features, per the
user's 2026-10-11 instruction; release/security gates are unchanged. Latest evidence:
[deployment-first progress](release-progress-2026-10-11.md).
Planning date: 2026-10-11 (Asia/Taipei).

This document does not authorize opening public ports, enabling hosted source egress,
or bypassing `REVIEW_STACK_DEPLOYMENT_TIER`. The application remains runnable locally.
It does not introduce Slice 5 or later product behavior.

## Budget and account setup

### Hetzner (existing host selected)

The user's Console screenshot lists CPX02 with 1 vCPU, 1 GB RAM, 20 GB disk,
and US$7.49/month. This is the displayed host price, not a complete invoice including
tax, backups, AI, or other usage. Do not resize, rebuild, or overwrite this server.
Its capacity for the full application and isolated workers has not been established.

For a new host, verify availability and the full monthly total in the user's Console.
On 2026-10-11 the [official cloud page](https://www.hetzner.com/cloud/) labels the
Cost-Optimized tier "Currently not available". The
[June 2026 price adjustment](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/)
lists EU CX33 at US$9.99 and CAX21 at US$12.49, excluding IPv4 and tax; those are
listed prices, not proof of current stock or a complete monthly bill. Do not promise
a sub-US$20 configuration from those prices alone. Add backups, IPv4, private
storage, off-host database backups, tax, and any usage charges before confirmation.

Prefer an available x86-64 host with memory headroom if it fits the budget; an ARM
host requires explicit Linux/ARM builds and native-dependency/Prisma tests. If the
available plans exceed budget, stop before provisioning and present alternatives.
The user can share a redacted plan/price screenshot; account credentials, API tokens,
private keys, private source, and database connection strings must not be in it.

### DigitalOcean (previous candidate; fallback only)

DigitalOcean Basic / Regular CPU Droplet, 2 GiB RAM, 1 vCPU, 50 GiB SSD:

| Item | Monthly planning amount |
| --- | ---: |
| Droplet | US$12.00 |
| Percentage-based daily host backups (30%) | US$3.60 |
| Remaining budget for private artifact storage and off-host database backups | US$4.40 |

Prices were checked against the [Droplet pricing page](https://www.digitalocean.com/pricing/droplets)
and [backup pricing documentation](https://docs.digitalocean.com/products/backups/details/pricing/).
The remainder is a budget allocation, not a storage quote or a hard billing cap.
Tax, domain registration, AI provider charges, traffic/storage overages, and temporary
release-testing resources are not included. Confirm whether the user's US$20 budget
also includes those costs before provisioning. Avoid optional managed databases,
load balancers, and paid control panels at this starting budget.

The user must manage the provider account, payment, and MFA personally.
Do not request account passwords or secret API keys in chat. Do not create billable
resources before the clean-build and resource tests establish a viable configuration.

## Intended topology after release approval

One Linux host runs a TLS reverse proxy, web/API service, PostgreSQL, and a durable
job coordinator as separate restricted services. No public PostgreSQL, application
port 3000, worker, or management endpoint is exposed. Public traffic enters only
through the HTTPS edge after release approval; administrative SSH is restricted.

Git validation uses job-specific non-root sandboxes with read-only base filesystems,
separate writable workspaces, quotas, and network denial after object acquisition.
Putting a child process inside the web container is not sufficient isolation.
Neither web/API nor untrusted workers receive a host Docker socket or host secrets.
Hosted AI and Git validation have separate credential and network boundaries.

Start with one running generation/validation job across the host, bounded queues,
request/upload limits, cache limits, and cleanup. This is a target policy, not an
implemented setting. Benchmark representative large PRs before accepting the
existing 1 GB host; do not assume swap establishes workload viability.
Build immutable images in CI rather than compiling on the small production host.

Private encrypted artifact storage and encrypted off-host database backups are still
required. Host snapshots do not replace PostgreSQL-consistent backups or a tested
restore procedure. Never upload the current `.env.local`, `.data`, shared-data
directory, or private source to a build context or public bucket.

This configuration has no high availability: one host failure affects the whole app.
OS updates, database administration, monitoring, patching, and recovery are our
operational responsibility, not managed-service features.

## Implementation and release sequence

1. Verify a clean Linux build from the exact tracked sources and lockfile. Prisma
   imports now target the generated `client` entry directly rather than an ignored,
   manually created `index.ts`; `postinstall` and `db:generate` generate the client.
   Local generation and typechecking pass. Do not copy the local Windows engine or
   assume a local build proves Linux. Docker is installed on the remote host, but no
   application image build or container smoke test has been performed.
2. Resolve functional test failures and release-blocking dependency findings, retaining
   the user-owned review policy changes. Complete the active Slice 4 gate; record any
   spec conflict before changing review semantics.
3. Implement the missing production adapters and controls listed in
   [production readiness](../production-readiness.md): identity/session/CSRF,
   current repository authorization, secrets, transactional persistence and migrations,
   encrypted quarantine/artifacts, durable jobs, isolated workers, abuse controls,
   audit, retention, and operations. Do not weaken those requirements to fit the budget.
4. Keep hosted generation disabled for production until organization consent, provider
   retention review, credential isolation, cost quotas, source-egress audit, and the
   threat-model update are complete. Local Gemini support is not production support.
5. Complete the [pre-production checklist](../security/pre-production-security-test.md)
   against the frozen commit, image digest, migrations, and configuration, including
   full security scans, manual tests, staging evidence, load tests, and restore tests.
   Staging must use separate data and credentials; plan its temporary cost separately.
6. Reuse the existing host only after viability and costs are established. Prepare
   restricted access, encryption, backups, deployment/rollback, HTTPS, and alerts.
   Open production traffic only after all release evidence and sign-offs are complete.

The current `production` and `staging` runtime responses remain `503` with
`RELEASE_GATE_INCOMPLETE`. Do not change the tier to `local` or expose a development
server/tunnel as a workaround. No public deployment has been performed by this plan.

## Current verification evidence

Verification date: 2026-10-11 (Asia/Taipei). These results concern a dirty local
working tree, not a frozen release SHA, and do not approve a production release.

- `npm run db:generate`: passed after stopping the local development server, which
  had locked the Windows Prisma engine DLL.
- `npm run check`: lint and typecheck passed; tests reported 334 passed, 6 failed,
  and 2 skipped. The six failures concern human approval versus Agent Check progress
  and independent Senior scope. Preserve the user-owned policy changes; reconcile
  their expectations with the authoritative specs before changing review semantics.
- `npm run security:baseline`: separately passed, 137 tests across 36 files.
- `npm run build`: separately passed on Windows. This does not establish a clean
  Linux image build or production readiness.
- Local development was restarted on port 3000. `/api/health` and the requested
  PR 745 overview returned HTTP 200 after the Prisma import changes.

Earlier on 2026-10-11, `npm run security:check` failed at
`npm audit --audit-level=high` with 10 high and 1 critical dependency findings.
The chained security baseline did not run in that command. This is a failed release
gate, not complete release evidence. Subsequent dependency remediation, clean local
installation, and regression coverage now produce a passing `security:check` with
zero known npm vulnerabilities and 158 passing baseline tests. Six existing functional
test failures and the production-readiness/security-coverage blockers remain. See
the progress record for exact changes and the limits of the verification performed.

## Host preparation evidence

SSH uses the existing local key and strict checking of the ED25519 host fingerprint
independently read through the user's Hetzner Console. No password or private key
was collected in chat.

The host is Ubuntu 24.04.4 LTS, amd64. Before preparation there were no application
services or container runtime packages. The bootstrap files under `ops/single-host/`
were uploaded to `/root/review-stack-bootstrap.Z4rLWF`; `bash -n`, `--dry-run`, and
`--apply` completed successfully. Installation used Docker's signed official Ubuntu
repository. Existing Docker configuration or runtime packages cause preflight to
refuse installation rather than uninstalling or overwriting them.

Post-install checks:

- Docker Engine 29.9.0 and Compose v5.6.0; zero containers.
- JSON file logging rotates at 10 MB with at most three files per container.
- Only SSH TCP 22 listens on external interfaces; DNS TCP 53 is loopback-only.
  There is no application, database, or Docker TCP management listener.
- RAM: 932 MB total, approximately 563 MB available; no swap.
- Root filesystem: 19 GB, approximately 16 GB available.
- UFW remains inactive; SSH and firewall policy were not changed. Docker-published
  ports can bypass UFW, so future edge restrictions require explicit verification.

No application source, environment files, credentials, repository artifacts, or
database data were uploaded. No containers, website, TLS edge, backups, production
identity, or isolated validation workers were deployed. Public traffic remains
blocked by the application release gate even though the host runtime is prepared.
