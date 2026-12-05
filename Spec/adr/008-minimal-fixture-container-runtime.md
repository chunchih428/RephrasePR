# ADR-008: Minimal Linux container runtime

Status: accepted for fixture preview and blocked production packaging.

## Context

The first actual image scan found High/Critical findings in Debian 12 packages
and the Node image's bundled npm tree even though project `npm audit` was clean.
Many Debian findings had no packaged fix. Shipping npm/Yarn is unnecessary:
the web server and validation worker invoke Node directly. Hiding unfixed findings
or weakening the scan would not establish a trustworthy artifact.

## Decision

- Use a digest-pinned official Node.js 22 Alpine image and apply available APK
  security updates when building. This changes container userspace, not the host OS.
- Generate Prisma and install native Next/Sharp dependencies inside Linux/musl;
  never copy generated Windows clients or binaries into images.
- Keep npm in dependency/build stages, remove npm/Corepack/Yarn from the runtime,
  and copy only installed project runtime dependencies where the preview worker
  needs them. Do not execute npm at runtime.
- Keep the actual image Critical/High scan as a failing gate, including unfixed
  findings. The previous scan report remains evidence of the rejected candidate.
- Require real Linux startup, blocked-production HTTP checks, and a complete
  fixture worker/browser/restart test for the musl artifact. A Windows build is
  insufficient evidence of native compatibility.
- Production readiness, authentication, private-source access, and release sign-off
  remain unchanged and blocked. The preview remains localhost/SSH-only with no egress.

## Tradeoffs

Alpine uses musl rather than glibc, so native modules need separate compatibility
verification on each supported architecture. CI currently proves Linux amd64;
ARM64 is not claimed. APK updates are time-dependent even with a pinned base:
retain the exact image digest and scan report, then promote that built artifact
rather than rebuilding an already approved release on the production host.

## Internal networking and localhost ingress

Actual Docker 29 CI exposed an invalid earlier assumption: a service connected
only to internal networks cannot publish ports. See the
[Docker networking discussion](https://github.com/moby/moby/discussions/53256) and
[network isolation documentation](https://docs.docker.com/reference/cli/docker/network/create/#network-internal-mode---internal).
Keep web/workers exclusively internal and use a separate non-root, read-only,
resource-limited TCP relay with a fixed `web:3000` destination. Only the relay
joins an ingress network and publishes `127.0.0.1`; request headers and URLs cannot
select another destination. Its standard Node streams preserve backpressure,
timeouts bound idle connections, and no payload is logged. Byte-stream and failed
upstream tests cover this boundary. Docker Engine 28+ is required to avoid older
localhost port-publishing behavior. This remains a fixture/packaging ingress,
not the production TLS/authentication/rate-limiting edge.
