# ADR-004: Local Hosted Agent Provider

**Status:** Superseded in part by ADR-005; remaining decisions accepted for local development only

## Context

The external-agent workflow in ADR-003 preserves privacy and vendor neutrality but requires a user to run an agent and upload a result. The product owner has chosen to prototype a one-click background workflow using a personal Gemini API credential before deciding how hosted execution will be funded, authorized, and operated in production.

This introduces a new source-egress and credential boundary. It must not silently weaken exact-SHA validation, allow provider-generated commands to execute, or imply production readiness.

## Decision

- Add an optional `gemini` hosted Agent Profile behind `REVIEW_STACK_HOSTED_AGENT_MODE=gemini`.
- Enable it only when `REVIEW_STACK_DEPLOYMENT_TIER=local` and a server-only `GEMINI_API_KEY` exists.
- Keep provider credentials out of task bundles, browser props, URLs, logs, diagnostics, and persisted job documents.
- Send only the exact public PR Base-to-Head diff and safe task metadata to Gemini.
- Treat repository content and Gemini output as untrusted data.
- Gemini produces a structured semantic partition plan; ADR-005 replaces the original file-only partition with verified change segments. An isolated local worker deterministically creates patches. Gemini receives no shell, GitHub write, filesystem, or network tool.
- Every result enters the same quarantine, bundle-contract, patch-application, and final-tree verification path as an external upload.
- Hosted generation creates a verified Draft Stack Revision only. It cannot activate a Stack or mutate GitHub.
- Local background generation additionally issues a separate, stateless AI review of low- and medium-risk deterministic commit patches. This review has no execution tools, is bounded by the existing worker deadline, and remains reference-only. Store immutable task/bundle/SHA/patch-bound evidence beside the verified artifact, not in the uploaded result or human approval records. Unavailable or invalid reviews remain unchecked and do not prevent publishing an otherwise valid stack. This does not enable production hosted execution or cross-round review carryover.
- Preserve the external task/download/upload path as the vendor-neutral and private-source fallback.

## Initial limitations

- Public repositories only; no GitHub credential is passed to the hosted worker.
- The original one-file-to-one-commit limitation is superseded by ADR-005.
- Local filesystem job state and child processes are development infrastructure, not durable production jobs.
- No production deployment, private-source use, or multi-tenant credential storage is authorized by this ADR.

## Consequences

- A user can request background generation and later preview a validated Draft Stack without manually packaging a bundle.
- Model output cannot change source content because patches are derived from the authoritative Base and Head trees.
- Verified segment grouping can express multiple semantic units in one file as described by ADR-005.
- A future production hosted Agent Profile requires organization consent, encrypted secret management or BYOK, durable queues, cost controls, retention disclosure, egress policy, audit events, and production worker isolation.

## Revisit when

- Hunk-level semantic splitting is required.
- Private repositories are considered for hosted processing.
- The first production hosted-agent credential or billing model is selected.
