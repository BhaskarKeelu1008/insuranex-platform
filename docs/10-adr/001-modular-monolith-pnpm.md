# ADR-001: Modular Monolith with pnpm Workspaces

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 0

## Context

InsuraNex needs clear module boundaries (engines, apps, shared libs) while remaining deliverable by a small team. Premature microservices would increase operational cost without proven scale needs.

## Decision

- Use a **pnpm** monorepo (`apps/*`, `packages/*`).
- Ship as a **modular monolith**: one primary API deployable (`apps/api`) plus `apps/worker`.
- Enforce package boundaries so engines can be extracted later if required.
- Do **not** create unnecessary microservices initially.

## Consequences

- Simpler local dev, transactions, and consistent authz.
- Requires discipline on dependency direction (documented in master architecture).
- Future extraction possible without rewriting domain logic.

## Alternatives Considered

- Polyrepo microservices — rejected for Phase 0–10 complexity.
- npm/yarn workspaces — pnpm preferred for strictness and disk efficiency.
