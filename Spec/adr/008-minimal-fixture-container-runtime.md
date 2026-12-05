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
