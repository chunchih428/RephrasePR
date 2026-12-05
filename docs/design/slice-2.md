# Slice 2 design: read-only GitHub boundary and immutable rounds

## Outcome

Slice 2 now has a locally runnable, credential-free representation of the GitHub App flow. An authenticated fixture identity can list its authorized repository and pull requests, import one exact PR Base/Head snapshot, and create or reuse an immutable Review Round. Signed webhook deliveries enter through an idempotent persistence port and synchronize through a separate service. The UI renders connection, repository, PR, current/historical/stale, degraded, not-found, and lost-access states from typed fixtures.

This is a local integration gate, not authorization to process real private repositories. Staging and production remain fail closed.

## Boundary flow

```text
browser/API caller
  -> authenticated fixture identity
  -> current repository authorization (deny unknown/stale)
  -> read-only GitHub metadata/ref port
  -> exact PR/Base/Head snapshot
  -> unique immutable Review Round
  -> versioned API DTO
  -> integration adapter
  -> UI view model
```

Webhook processing is deliberately separated:

```text
raw request bytes
  -> size limit
  -> HMAC-SHA256 verification
  -> minimal normalized identifiers + payload hash
  -> delivery-ID reservation
  -> 202 acknowledgement
  -> asynchronous sync service (production queue still required)
```

## Threat model and controls

| Threat | Implemented control | Production work still required |
| --- | --- | --- |
| Cached private metadata after access loss | Authorization is checked before reads and again before import persistence/response; denied responses contain no repository, PR, round, source, summary, or discussion data. | Real GitHub permission adapter, revocation event handling, policy TTL, IDOR/DAST tests. |
| Forged or modified webhook | Exact raw bytes are verified before JSON parsing with strict SHA-256 syntax and constant-time digest comparison. | Secret manager, rotation/dual-secret rollout, staging delivery evidence. |
| Webhook replay or collision | Unique delivery ID, same-body replay detection, different-body collision rejection, single processing claim. | PostgreSQL transaction and persistent queue/outbox. |
| Repository substitution in webhook payload | Payload supplies only an installation/repository locator; the read adapter resolves the authoritative repository boundary before PR synchronization. | Real installation-scoped token provider and GitHub-host allowlisted client. |
| Round overwrite or out-of-order event | Unique PR/Base/Head tuple; round records are frozen; latest PR tuple is mutable and timestamp-guarded; historical status is derived. | Transaction/concurrency tests against PostgreSQL. |
| GitHub source mutation | Public GitHub port contains read methods only and advertises only metadata/contents/pull-request read capabilities. | Review the real HTTP adapter and GitHub App manifest before enabling credentials. |
| Source leakage through UI error state | Lost-access fixtures contain no rounds, commit summaries, discussions, or attention items; DTO/problem mapping separates denied/rate/auth states. | Authenticated browser testing and cache/CDN review in staging. |
| Fixture boundary exposed as production | Fixture runtime requires local deployment tier. Optimized builds additionally require the explicit loopback-only local launcher opt-in defined in ADR-009; raw starts remain disabled, and staging/production readiness returns 503. | Durable adapters and every pre-production security gate. |

## Contract mapping

`schemas/github/v1/openapi.json` is the Slice 2 wire contract. `src/integration/github-view-model.ts` is the only cross-layer mapping introduced during integration. It preserves full Base/Head SHAs and maps absent Stack/Review data to `none` and zero values instead of inventing results. UI-only fixtures remain separate from authoritative backend DTOs.

## Deliberately deferred

- Real GitHub OAuth/App installation and secure session lifecycle.
- Installation token acquisition and secret storage.
- Production GitHub HTTP client, SSRF/redirect/time/rate-limit controls.
- PostgreSQL migrations and adapters.
- Transactional webhook persistence plus queue/outbox and retry worker.
- Opaque repository/PR pagination.
- Audit events, operational metrics, backup/restore, incident drills.
- Standard and deep Codex Security scans, authenticated DAST, manual authorization/IDOR testing, and independent penetration testing against the release SHA.

The exact list is retained in `docs/production-readiness.md` and `docs/security/pre-production-security-test.md`. Incomplete coverage is a failed release gate.

