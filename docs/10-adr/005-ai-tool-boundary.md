# ADR-005: Model-Agnostic AI Gateway with Mandatory Tool Boundary

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

Agentic AI is a differentiator for product import, configuration assistance, and omnichannel service. Unconstrained model access to data or silent activation of rules would violate security and regulatory expectations.

## Decision

- Implement a **model-agnostic** gateway in `packages/ai-engine`.
- All agent capabilities exposed as **tools** via `packages/agent-sdk`.
- Every tool declares input/output schema, permissions, audit, approval, tenant scope.
- Deterministic engines remain authoritative for premium, rules, permissions, and financials.
- AI may draft configuration only; never auto-publish.

## Consequences

- Slightly more engineering to wrap tools, but safe and auditable.
- Provider swaps do not rewrite business logic.
- Product Import AI and WhatsApp journeys share the same tool boundary.

## Alternatives Considered

- Direct DB/RAG agent with broad SQL — rejected.
- Hard-wire a single LLM vendor SDK across domain code — rejected.
