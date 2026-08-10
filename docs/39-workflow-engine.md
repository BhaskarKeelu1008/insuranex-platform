# Phase 17 — Workflow Engine

Generic, configuration-driven workflow orchestration for InsuraNex.

## Separation of concerns

| Concern | Owner |
|---------|--------|
| Business state (quote.status, claim.status) | Domain engines |
| Process state (instance/task) | Workflow engine |
| Conditions | `@insuranex/rule-engine` (+ money-safe compare) |
| Permissions | RBAC `WORKFLOW:*` |
| Task eligibility | Assignment + claim + permission |

## Package

`@insuranex/workflow-engine`

- Graph validation / checksum
- Condition selection
- Parallel ALL / ANY / N_OF_M planning
- Action dispatcher registry
- Demo graphs (quote / simple / parallel)

## Runtime flow

```
startWorkflow(code, resource)
  → resolve published version (pinned)
  → create instance + history
  → auto-transition from START
  → create tasks for state
  → approve/reject/rework task
  → transition + dispatch business actions
```

Published versions are immutable. Instances always keep `workflowVersionId`.

See ADR 013.
