# Phase 17 — Workflow Configuration

## Definition + version lifecycle

Aligned with Configuration Engine:

`DRAFT → VALIDATED → UAT → APPROVED → PUBLISHED → SUPERSEDED / RETIRED`

Studio paths:

- `/workflows/definitions`
- `/workflows/definitions/:id` (builder + advanced JSON + preview + lifecycle)

## Graph model

Stored on `workflow_versions.graph`:

- `states[]` — START / NORMAL / END, optional task + assignment + SLA + approvalMode
- `transitions[]` — from/to, rule-engine conditions, actions, priority
- `startStateCode`, `endStateCodes`

## Seed workflows

Per tenant (system, cloneable):

- `QUOTE_APPROVAL`
- `POLICY_APPROVAL`
- `CLAIM_APPROVAL`
- `SETTLEMENT_APPROVAL`

Platform-owned definitions are marked `isSystem`; tenants clone rather than mutate.
