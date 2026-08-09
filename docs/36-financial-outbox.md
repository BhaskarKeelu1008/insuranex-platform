# Phase 14 — Reliable Financial Outbox

## Architecture (Option B)

`financial_events` is the durable transactional outbox. No separate `outbox_events` table.

Flow:

1. Business TX inserts `financial_events` (`PENDING`) in the **same** PostgreSQL transaction
2. COMMIT
3. `pnpm dev:worker` claims with `FOR UPDATE SKIP LOCKED`
4. Accounting engine posts journal → `PROCESSED` / `RETRY` / `DEAD`
5. Authorized replay: `POST /finance/outbox/:id/replay` (`OUTBOX:REPLAY`)

## Local commands

```bash
pnpm infrastructure:up
pnpm db:migrate
pnpm db:seed
pnpm dev:api
pnpm dev:worker
pnpm dev:admin
```

Worker health: `http://localhost:3010/health`

Env (optional):

- `FINANCE_OUTBOX_MAX_ATTEMPTS` (default 8)
- `FINANCE_OUTBOX_BACKOFF_MS` (comma-separated ms)
- `FINANCE_OUTBOX_BATCH_SIZE` (default 10)
- `FINANCE_OUTBOX_POLL_MS` (default 2000)
- `WORKER_HEALTH_PORT` (default 3010)
- `WORKER_ID`

See ADR: `docs/10-adr/010-transactional-outbox.md`
