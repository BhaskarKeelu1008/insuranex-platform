# ADR 013 — Generic Workflow Engine

## Status

Accepted — Phase 17

## Context

Domain modules historically used inline `*_approvals` tables. Phase 17 requires a reusable, configuration-driven process engine for quote/policy/claim/settlement (and future) approvals without product-specific workflow services.

## Decision

1. **Dedicated workflow tables** (`workflow_definitions`, `workflow_versions`, instances, tasks, history, delegations). Graph snapshot lives on immutable `workflow_versions.graph` JSONB.
2. **Business state stays in domain engines.** Workflow orchestrates transitions and dispatches named actions (`QUOTE_APPROVE`, …) via a registry — it does not replace quote/claim engines.
3. **Conditions reuse `@insuranex/rule-engine`**, with money-safe numeric compare via `@insuranex/rating-engine` money helpers.
4. **Version pinning:** instances store `workflowVersionId`; publishing V2 never mutates running V1 instances.
5. **RBAC + assignment both required** for task actions (permission alone is insufficient when assigned to another user).
6. **Notifications** are interface-only in Phase 17 (no Notification Engine / no financial outbox misuse).

## Consequences

- Studio can author/publish workflows and operate a task inbox.
- Existing domain approve APIs remain; workflow can drive domain status through registered handlers.
- Full BPMN designer deferred; JSON + visual state list is sufficient.
