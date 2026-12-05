# Native Linux local setup

This is the recommended path for a personal Linux machine. The fixture app needs
Node.js 22, npm, and Git. It runs one optimized web process and starts validation
workers on demand. No image, PostgreSQL, Redis, separate queue, or model key is
needed to upload and review the supplied example. Build once, then start quickly.

## Install the environment

On Ubuntu/Debian, install the OS tools:

```sh
sudo apt-get update
sudo apt-get install -y git curl ca-certificates openssl
```

If Node.js 22 is already installed, skip the following commands. Otherwise, one
option is [nvm's official installer](https://github.com/nvm-sh/nvm#install--update-script).
Download and inspect it before execution:

```sh
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh -o /tmp/nvm-install.sh
less /tmp/nvm-install.sh
bash /tmp/nvm-install.sh
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm install 22
nvm use 22
node --version
npm --version
git --version
```

Use an actively supported Linux distribution compatible with Node.js 22. The
repository's `.nvmrc` selects that major version. Installation/build needs network
access and more memory than the running app; no 1 GB build-host guarantee is made.
No native compiler is required by the fixture path on CI's Linux x64 platform.

## Install and run

```sh
git clone https://github.com/chunchih428/RephrasePR.git
cd RephrasePR
npm run local:setup
npm run local
```

Open <http://localhost:3000>. Choose **Upload result**, select
`fixtures/valid.reviewstack`, wait for verification, and open the result. Stop
with Ctrl+C. Later starts only need `npm run local`.

Setup uses `npm ci --legacy-peer-deps`, generates the Linux Prisma client, and
builds Next.js. It creates a private `.env.local` from `.env.example` only when
neither `.env.local` nor `.env` exists. It preserves existing files, prints no
configuration values, and never creates/migrates/seeds a database. Existing
custom configuration may require adjustments; setup does not overwrite it.

The launcher uses the optimized build, binds only `127.0.0.1`, and refuses a
non-local deployment tier. Keep the browser origin consistent. To change ports:

```sh
PORT=3100 REVIEW_STACK_APP_ORIGIN=http://localhost:3100 npm run local
```

For editing source, use `npm run local:dev`; stop it before rebuilding. Raw
`npm start` is not the fixture launcher: compiled fixture task/identity APIs
remain disabled there. The explicit local launcher is documented in
[ADR-009](../../Spec/adr/009-compiled-local-runtime.md).

## Data, updates, and verification

Uploaded artifacts and worker results live under ignored `.data/` unless
`REVIEW_STACK_DATA_ROOT` is set. Keep that directory private and back it up if
needed. Verified artifacts persist across restarts; in-memory fixture task and
review state does not provide durable multi-user persistence.

Stop the app before updating:

```sh
git pull --ff-only
npm run local:setup
npm run local
```

Run the checks separately when changing code:

```sh
npm run release:check
npm run local:verify
```

The Linux smoke starts and stops an isolated app on port 3107, uploads the real
fixture, checks worker output, and issues/pulls a scoped task. CI additionally
runs Chromium. Database tests are explicitly opt-in locally; CI runs them against
fresh PostgreSQL. See [verification](verification.md) for coverage and evidence.

## Optional persistence and remote access

Use a dedicated PostgreSQL database for durable development/public-PR or hosted
Gemini paths. Set both database URLs in `.env` (Prisma CLI reads that file), then
run `npm run db:migrate` and `npm run db:check`. Set
`REVIEW_STACK_GITHUB_MODE=database` for that adapter. Do not apply the initial
migration blindly to an existing populated database. See the
[README configuration](../../README.md#optional-local-postgresql).

For access from another personal machine, retain the loopback listener and use
an authenticated tunnel:

```sh
ssh -N -L 3000:127.0.0.1:3000 USER@YOUR_LINUX_HOST
```

Open localhost on the client. Fixture identity is synthetic test data; it is not
authentication for an internet-facing or shared service. Native child workers
run with your OS permissions. The [optional Docker preview](quick-start.md)
adds restricted web/worker networking, at the cost of image builds and two
containers. Public production deployment remains blocked by the existing
[release gates](../production-readiness.md).
