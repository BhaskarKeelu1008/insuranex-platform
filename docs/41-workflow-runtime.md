# Phase 17 — Workflow Runtime

## Concurrency

- Instance transitions: optimistic `versionNumber` + `status=RUNNING` predicate
- Task claim/approve: optimistic `versionNumber` + status predicate
- Parallel groups: increment `receivedApprovals`; cancel siblings when satisfied

## Idempotency

- `workflow_instances.idempotency_key` (tenant unique)
- Business action keys: `wf:{instanceId}:{transition}:{version}:{actionKey}`
- Domain handlers no-op when status already terminal

## Notifications

Emit via `WorkflowNotificationEmitter` abstraction only:

`WorkflowTaskCreated`, `WorkflowTaskAssigned`, `WorkflowApproved`, `WorkflowRejected`, …

Do **not** use `financial_events`. Delivery is Phase 18.

## Documents / finance

- `GENERATE_DOCUMENT` action key is registered as a no-op hook (Document Engine integration point)
- Financial side-effects remain in domain services + Phase 14 outbox
