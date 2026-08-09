# 21 — Endorsement Engine

## Package

`@insuranex/policy-transaction-engine` owns:

- status transitions
- change-set apply-in-memory
- before/after projection
- effective-date validation
- optimistic concurrency assert
- execution key helper
- premium impact via rating-engine + rule-engine

Nest controllers stay thin; persistence and orchestration live in `PolicyTransactionsService`.

## Endorsement configuration

Table `policy_transaction_types` (platform and/or tenant):

- `code`, `nameKey`, `descriptionKey`
- `transactionKind`
- `applicableLobs` / `applicableProducts`
- `allowedFields` / `allowedSections`
- `requiresApproval`, `recalculationRequired`, `documentGenerationRequired`
- `allowBackdating`, `effectiveDateRules`
- `status`, `effectiveFrom` / `effectiveTo`

Seeded examples: `ADDRESS_CHANGE`, `VEHICLE_CHANGE`, `COVER_ADD`, `SUM_INSURED_CHANGE`, `DRONE_CHANGE`, `CANCELLATION`, `REINSTATEMENT`, `GENERAL_CORRECTION`, …

## APIs

```text
GET    /policies/:id/transactions
GET    /policies/:id/transactions/types
POST   /policies/:id/transactions
GET    /policies/:id/transactions/:transactionId
PATCH  /policies/:id/transactions/:transactionId
POST   …/validate | /submit | /approve | /reject | /execute | /cancel
```

No direct “mutate policy fields” endpoints.

## UI

Generic Studio routes:

- `/policies/:id/transactions`
- `/policies/:id/transactions/new` — endorsement builder (current vs proposed)
- `/policies/:id/transactions/:transactionId` — before/after, premium impact, lifecycle actions

Fields come from product configuration + endorsement type + current snapshot. No `DroneEndorsementPage`.

## Cancellation / reinstatement / correction

All are transaction kinds on the same engine:

- Cancellation → execute → policy status `CANCELLED` on new version (refund/payment deferred)
- Reinstatement → requires cancelled policy → `ACTIVE`/`ISSUED` foundation
- Correction → versioned + audited like endorsements

## Effective dates

Config-driven: policy period bounds, backdating flag, optional future rules. Arbitrary backdating is blocked when `allowBackdating=false`.

## Demonstration matrix

| Product | Same engine | Example change |
|---------|-------------|----------------|
| Motor Private Car | Yes | `vehicle.registrationNumber`, vehicle value, add cover |
| Property | Yes | address / building value |
| Commercial Drone | Yes | `drone.serialNumber` / `drone.value` |

## Schema

- `policy_transaction_types`
- `policy_transactions`
- `policy_transaction_changes`
- `policy_transaction_approvals`

Migration: `0006_phase8_policy_transactions.sql`.
