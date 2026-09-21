# Slice 1 design: verified local Review Stack

## User-visible outcome

For the fixture pull request, a user can upload one `.reviewstack` archive, watch its validation state, inspect actionable diagnostics, preview the resulting sequential Review Stack only after the final Git tree is verified, and explicitly make that verified draft active.

## Local runtime boundary

- The Next.js request process performs coarse upload checks, writes the original bytes to quarantine, creates an attempt record, and starts a separate local worker process.
- The worker alone parses the archive and runs Git. Uploaded content is never executed.
- The fixture repository is distributed as a read-only Git bundle. The local bare cache and every validation worktree are rebuildable data under `.data/`.
- Production and staging remain fail-closed until real authentication, repository authorization, durable storage/jobs, and container-grade worker isolation are implemented.

## Bundle v1 contract

The canonical machine-readable contracts are:

- `schemas/reviewstack/v1/manifest.schema.json`
- `schemas/reviewstack/v1/agent-result.schema.json`

The archive contains only `manifest.json`, `agent-result.json`, and contiguous `commits/NNN.patch` members. Protocol `1.0` is the only accepted version in this slice.

## Local limits

| Limit | Value |
| --- | ---: |
| Compressed upload | 10 MiB |
| Expanded archive | 40 MiB |
| Archive members | 35 |
| Individual member | 8 MiB |
| Path length | 128 UTF-16 code units |
| Reframed commits | 32 |
| Worker wall time | 30 seconds |

Members with unsafe paths, links, device types, executable mode bits, nested archive names, encryption, duplicate names, unsupported compression, or undeclared content are rejected before patch processing.

## Stable diagnostics

- `BUNDLE_EXTENSION_INVALID`
- `BUNDLE_TOO_LARGE`
- `ARCHIVE_INVALID`
- `ARCHIVE_LIMIT_EXCEEDED`
- `ARCHIVE_UNSAFE_MEMBER`
- `ARCHIVE_UNEXPECTED_MEMBER`
- `SCHEMA_INVALID`
- `PROTOCOL_UNSUPPORTED`
- `SHA_BINDING_MISMATCH`
- `CHECKSUM_MISMATCH`
- `PATCH_SEQUENCE_INVALID`
- `PATCH_APPLICATION_FAILED`
- `PATCH_OUTPUT_UNSAFE`
- `FINAL_TREE_MISMATCH`
- `VALIDATION_INTERNAL_ERROR`

Diagnostics expose member names, commit sequence, expected/actual checksums or tree IDs, and schema locations when safe. They never include patch bodies or source lines.

## Persistence

Each local attempt is stored beneath `.data/reviewstack/attempts/<content-id>/` with an immutable quarantined bundle, a small atomic state document, and a normalized verified workspace or diagnostic report. Identical bytes coalesce into one attempt. A verified result is immutable and previewable; explicit activation updates only the local selection state. An invalid or interrupted result is not reviewable.

The PostgreSQL schema remains the production data-model target. This local file adapter makes Slice 1 runnable without external services and is not a production storage substitute.

## Gate evidence

- A valid fixture bundle reconstructs the fixture Head tree and produces per-commit tree IDs and diffs.
- Corrupt checksum, unsafe archive, patch failure, and final-tree mismatch fixtures never produce a reviewable workspace.
- Unit and integration tests verify archive limits, schema/sequence checks, hook suppression, isolated worktree cleanup, and final-tree identity.
