# Operations Runbook (Phase 20)

## Health endpoints

### API

| Endpoint | Meaning | Success | Failure |
|----------|---------|---------|---------|
| `GET /health` | Coarse ok | 200 `{ status: "ok" }` | — |
| `GET /health/live` | Process up | 200 | — |
| `GET /health/ready` | DB + Redis (when required) | 200 `{ status: "ok", checks }` | **503** `{ status: "degraded", checks }` |

In `production` / `uat`, missing `DATABASE_URL` / `REDIS_URL` counts as down. In development, unset Redis may be `skipped`.

### Worker

Default port: `WORKER_HEALTH_PORT` (3010). Override probe URL with `WORKER_HEALTH_URL`.

| Endpoint | Meaning |
|----------|---------|
| `GET /health` or `/healthz` | Aggregate health + stats (503 if unhealthy) |
| `GET /health/live` | Process up |
| `GET /health/ready` | DB connectivity + poll loop healthy (503 if not) |

Studio / API ops status also probes the worker (`WORKER_HEALTH_URL` or `http://127.0.0.1:3010/health`).

## Platform operations API

Requires `OUTBOX:VIEW`:

- `GET /operations/status` — API degradation hint, DB/Redis/worker checks, global queue counts (finance outbox, document jobs, notification deliveries)
- `GET /operations/queues` — tenant-scoped queue counts for the authenticated tenant

Studio route: `/operations/status`.

## Outbox / document / notification recovery

### Finance outbox

1. Inspect `GET /finance/outbox` or Studio Finance → Events / Outbox (`OUTBOX:VIEW`)
2. Confirm worker is polling (`/health/ready`, `lastPollAt`)
3. Replay dead/retry events via existing **`OUTBOX:REPLAY`** — `POST /finance/outbox/:id/replay` (Studio replay control where exposed)
4. Do not manually edit `processing_status` in SQL unless you understand ADR 010 transition rules

### Document jobs

1. Check `document_generation_jobs` pending/failed/retry via ops status or DB
2. Ensure Chrome/Puppeteer is installed (`pnpm docs:install-chrome`) when renderer is `puppeteer`
3. Failed jobs retry per document-engine policy; fix root cause (template, storage, Chrome) before mass retry

### Notification deliveries

1. Ops status `notificationDeliveries` counts
2. Inspect Studio Notifications → Deliveries
3. Fix provider/config issues; rely on worker retry — no separate Phase 20 replay API beyond existing notification engine behavior

## Backup / restore (Postgres + documents)

**No PITR claim.** Operators own backup tooling for their cloud/on-prem Postgres.

### Postgres

1. Take a logical dump (`pg_dump`) or use managed automated backups
2. Restore to a compatible major version
3. Run `pnpm db:migrate` only if restoring a schema behind current code — prefer restore of a dump that already includes applied migrations

### Document storage consistency

Document binaries live outside Postgres (`DOCUMENT_STORAGE_ROOT` local or S3 via `DOCUMENT_STORAGE_PROVIDER`):

1. Backup **database and object storage together** (same approximate cutover window)
2. After restore, verify a sample `documents` row checksum/size matches the stored object
3. Orphaned files or missing objects are expected if backups are taken independently — reconcile before serving downloads

### Seed

`pnpm db:seed` is **demo/dev only**. Never run against production as a recovery path.

## Replay authority

Where available, authorized replay remains **`OUTBOX:REPLAY`** on finance outbox endpoints. Do not invent parallel replay paths for Phase 20.

## Related

- [36 — Financial outbox](./36-financial-outbox.md)
- [38 — Document storage](./38-document-storage.md)
- [49 — Observability](./49-observability.md)
