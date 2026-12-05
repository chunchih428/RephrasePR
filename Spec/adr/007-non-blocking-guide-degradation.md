# ADR-007: Non-blocking Local Guide Degradation

**Status:** Accepted for pre-production Review Stack generation

## Context

ADR-006 made proportional implementation-guide depth a publication gate. In practice, a provider can return a valid semantic commit partition and reconstructable patch sequence while omitting one file guide or making one explanation shorter than requested. Rejecting the entire Review Stack discards valid review units and repeats expensive generation work for a local presentation defect.

Guide quality and source identity do not have the same correctness role. Segment completeness, patch ordering, exact target binding, and final-tree equality protect the authority of the Review Stack and must remain fail-closed. A guide helps a reviewer understand an already verified change and can degrade locally without changing source identity.

## Decision

- Unknown, duplicate, or missing change segments remain a blocking error until a bounded targeted repair produces an exact partition.
- File-guide coverage and proportional depth receive bounded, targeted provider repairs for only the affected commits and files.
- If a local coverage repair remains unavailable, generation deterministically removes unrelated guides and creates a factual fallback from the commit purpose and authoritative segment metadata.
- If a guide remains shorter than the proportional target after bounded repair, the Stack may publish with that concise guide. This exception applies only to guide depth; schema validity, English-only content, exact file coverage, segment identity, patch validation, and final-tree identity remain enforced.
- A local guide failure must not trigger regeneration of unaffected commits or block an otherwise valid Review Stack.
- Local hosted plan schema/JSON errors may receive at most two additional format-repair requests within the existing worker deadline. Provider-facing field descriptions derive from the same strict local schema. For parsed plans, merge only the diagnosed fields and remove unexpected fields locally; ignore unrelated model edits. Diagnostics contain only schema-owned field paths and rules, never response bodies, source values, unknown property names, or credentials. Invalid repairs still fail closed, and all segment, patch, target-binding, and final-tree gates remain mandatory.

## Consequences

- Reviewers can begin work while one guide is concise or uses a conservative metadata-based fallback.
- Generated guide quality remains best-effort and locally repairable, while all source-integrity invariants remain hard gates.
- Hosted generation uses fewer repeated full-plan requests and is less likely to compound provider rate limits.
- ADR-006 remains authoritative for the detailed guide shape and proportional generation target, but its fail-closed consequence for guide depth is superseded by this decision.
