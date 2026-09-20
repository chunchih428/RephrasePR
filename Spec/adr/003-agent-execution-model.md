# ADR-003: Agent-Neutral External Execution

**Status:** Accepted

## Context

Users may prefer Codex, another coding agent, a custom SKILL, or an internal service. Private repositories may require local execution. Binding the product to one model would reduce adoption and make review behavior dependent on vendor-specific APIs.

## Decision

- Review Stack defines versioned capability, task, result, and bundle contracts.
- Users select the agent.
- Agents may integrate through CLI/SKILL, bundle exchange, or remote API.
- The server validates results and visualizes them uniformly.
- The server does not execute uploaded agent code.
- A future first-party hosted agent must use the same protocol.

## Consequences

- The product can support private local workflows and multiple agent vendors.
- Quality varies by agent, so generator identity, evidence, confidence, and deterministic validation stay visible.
- Task/result compatibility and reference tooling are core product responsibilities.
- Progress for external agents is event-based rather than a trustworthy percentage.

## Alternatives not selected

- **One built-in model:** simpler first demo but locks product behavior and source handling to one provider.
- **Arbitrary server plugins:** flexible but creates a large execution and supply-chain security boundary.
- **Unstructured prompt/response upload:** easy initially but impossible to validate and render consistently.

## Revisit when

Customers require managed execution, but retain the protocol boundary and make hosted execution an optional Agent Profile.
