# 28 — Payment Engine

## Package

`@insuranex/payment-engine`

Payment state machine separate from settlement calculation.

## Flow

```text
Settlement APPROVED
  → Payment REQUESTED / APPROVAL_PENDING
  → APPROVED
  → PROCESSING
  → SUCCESS | FAILED
```

## Numbering

Tenant-safe `PAY-YYYY-######` via `payment_number_sequences`.

## Idempotency

Unique `(tenant_id, idempotency_key)`.

Key = `settlementVersionId:clientKey` or `settlementVersionId:amount`.

Retries return the existing payment.

## Concurrency / balance

`FOR UPDATE` on settlement version + `payment_lock_version`.

Server rejects when `request > approved − paid` with `PAYMENT_AMOUNT_EXCEEDS_REMAINING`.

## Partial payments

Multiple SUCCESS payments until outstanding = 0 → settlement `PAID`.

Failed payments do not reduce remaining balance; settlement stays approved; retry allowed with a new request.

## Finance hooks

`claim_financial_events`: `PAYMENT_REQUESTED`, `PAYMENT_SUCCESS`, `PAYMENT_FAILED` for Phase 12. **No GL.**
