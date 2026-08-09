# 20 — Policy Servicing

## Purpose

Phase 8 delivers a **generic Policy Servicing & Endorsement Engine**. Issued policy versions are **immutable**. Changes go through controlled servicing transactions that create a new policy version after validation, optional approval, and atomic execution.

Same engine for Motor, Property, Commercial Drone, and future GI products — no product-specific endorsement pages.

## Core principle

```text
Issued Policy Version N
        ↓
Servicing Transaction (change set)
        ↓
Validate → Submit → Approve (if required)
        ↓
Execute (PostgreSQL transaction)
        ↓
Policy Version N+1 + snapshot + audit (+ documents)
```

Never `UPDATE policies SET …` for endorsement fields outside this path.

## Transaction kinds

| Kind | Purpose |
|------|---------|
| `ENDORSEMENT` | Structured field/cover changes |
| `CANCELLATION` | Cancel via transaction (sets cancelled state on new version) |
| `REINSTATEMENT` | Foundation reinstate from `CANCELLED` |
| `CORRECTION` | Audited typographical / data corrections |
| Renewal | Foundation/reference only — **not** a full renewal engine |

## Status lifecycle

```text
DRAFT → VALIDATED → APPROVAL_PENDING → APPROVED → EXECUTED
                 ↘ APPROVED (no approval) → EXECUTED
                 ↘ CANCELLED
REJECTED → DRAFT (edit) or CANCELLED
```

Transaction status is separate from policy status.

## Change-set model

Each change references a stable field key:

```json
{
  "fieldKey": "vehicle.registrationNumber",
  "op": "UPDATE",
  "oldValue": "TN01AB1234",
  "newValue": "TN01XY9999"
}
```

Ops: `ADD` | `REMOVE` | `REPLACE` | `UPDATE`. Cover toggles use `cover.<CODE>`.

Policy is unchanged until **EXECUTE**.

## Versioning

Reuse `policy_versions`. Each execution creates version N+1 with:

- source transaction id/type
- snapshot (field values, covers, totals, config snapshot)
- effective date, actor, timestamp
- premium components
- risks / covers rows for that version

Version N remains readable and unchanged.

## Concurrency

Optimistic: `basePolicyVersionNumber` captured at create. At execute, current policy version **must** still match. Otherwise `POLICY_VERSION_CHANGED` — user rebases.

## Idempotency

`execution_key = policyId:transactionId` unique per tenant. Re-execute of an `EXECUTED` transaction returns the existing policy; unique races resolve to the executed row.

## Premium

Reuse Phase 6 rating + rule engines on an **in-memory** proposed state. Persist:

- `previousTotalPayable`
- `newTotalPayable`
- `premiumAdjustment`

Currency comes from the **policy currency snapshot**, not the live tenant default.

## Approval & RBAC

Permissions:

- `POLICY_TRANSACTION:VIEW|CREATE|EDIT|VALIDATE|SUBMIT|APPROVE|EXECUTE|CANCEL`

Authorization checks permissions, never role names. Tenant isolation always from principal context.

## Documents

Reuse Phase 7 document engine. New documents attach to the **new** version; old documents remain on prior versions.

## AI readiness

Extension points exist for recommendation / explanation only. AI must never execute a transaction.

## Out of scope

Claims, payments, reinsurance, accounting, full renewals.
