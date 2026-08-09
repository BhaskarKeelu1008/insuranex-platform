# ADR 010 — Transactional Outbox for Financial Events

## Status

Accepted — Phase 14

## Context

Phases 12–13 posted accounting side effects with a **best-effort** pattern:

1. Business transaction commits (policy, claim, settlement, commission, reinsurance)
2. Caller invokes `FinanceService.ingestEventInternal`
3. Failures are swallowed in empty `catch` blocks

### Failure scenario

Policy issuance succeeds. Journal posting fails (closed period, missing rule, transient DB error).

**Result:** Policy exists with no durable financial event and no journal. The loss is silent and permanent.

## Decision

**Option B — Extend `financial_events` to act as the durable outbox.**

Do **not** introduce a second `outbox_events` table for finance.

| Option | Verdict |
|--------|---------|
| A. `outbox_events` → `financial_events` | Rejected — dual-write / reconciliation |
| **B. Extend `financial_events`** | **Accepted** |
| C. Both tables | Rejected — unnecessary duplication |

### Why PostgreSQL is the source of truth

- Financial integrity requires the same durability as business rows
- Event insert participates in the **same database transaction** as the business write
- Redis may later coordinate workers; it must never own financial event truth
- Kafka / RabbitMQ / microservices are deferred until outbox reliability is proven

### Worker processing model

1. Business TX inserts `financial_events` with `processing_status = PENDING`
2. COMMIT
3. `apps/worker` claims rows with `FOR UPDATE SKIP LOCKED`
4. Accounting engine builds and posts journal (authoritative)
5. Event → `PROCESSED` with `journal_id`, or `RETRY` / `DEAD`

### Retry model

Centralized backoff via `@insuranex/finance-outbox` config (`FINANCE_OUTBOX_*` env):

- Attempt N → `available_at = now() + backoff(N)`
- Status `RETRY` until max attempts
- Permanent / non-retryable errors → `DEAD` immediately

### Dead-letter model

`DEAD` events retain identity, idempotency key, attempt count, last error, correlation id.
Authorized operators inspect and replay via `OUTBOX:VIEW` / `OUTBOX:REPLAY`.

### Idempotency

Existing `(tenant_id, idempotency_key)` unique constraint remains.
Worker retries and replay re-use the same key; journal creation remains idempotent.

### Replay

`POST /finance/outbox/:id/replay` resets `DEAD` → `PENDING` without changing `idempotency_key` or event id.
If a journal already exists, processing is a no-op success.

### Correlation

Events carry `correlation_id`, `source_module`, `source_id`, optional `aggregate_type` / `aggregate_id`, and `tenant_id` for Policy → Event → Journal tracing.

### Tenant isolation

All enqueue / claim / replay paths filter by `tenant_id`. Worker processes multi-tenant rows but never cross-writes tenants.

### Financial integrity requirements

- Business commit without an outbox row is a bug
- Outbox row without a journal is expected until processed
- Duplicate journals must not occur under retry or multi-worker claim

## Consequences

- Domain services enqueue inside transactions; they no longer call synchronous auto-post
- Worker becomes mandatory for GL posting in local and production environments
- Manual `POST /finance/events` may still enqueue (and optionally process for Studio testing)
