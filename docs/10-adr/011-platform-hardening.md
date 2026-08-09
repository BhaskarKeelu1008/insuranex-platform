# ADR 011 — Platform Hardening (Financial / Security Integrity)

## Status

Accepted — Phase 15

## Context

Phase 13.1 architecture audit and Phase 14 outbox work left remaining P0/P1 hardening items:

- floating-point money arithmetic in API paths
- number sequences without row locks on some allocators
- tenant mutations missing `tenant_id` in WHERE
- CORS allow-all
- in-memory login rate limiting
- unbounded high-volume list endpoints
- missing `GET /audit` despite `AUDIT:VIEW`
- producer attribution without FK integrity

Phase 14 transactional outbox remains authoritative. This ADR does **not** introduce a second outbox.

## Decisions

### Money safety

- Authoritative helpers live in `@insuranex/rating-engine` (`moneyFromDecimal`, `moneyAdd`, `moneyMulRate`, `currencyScale`, `decimalIsNonZero`, …).
- Financial calculations must not use IEEE-754 arithmetic.
- `Number()` remains acceptable for non-financial UI/control values (page indexes, years, display order).
- Currency scale: VND/JPY/KRW = 0 minor units; USD/INR/CNY = 2. Rounding: HALF_UP. No silent FX conversion.

### Sequence concurrency

- Quote / Policy / Claim / Payment / Journal sequences use `SELECT … FOR UPDATE` then atomic `last_sequence` update.
- Updates include `tenant_id` in WHERE for defense-in-depth.
- Concurrent allocation must produce unique numbers (no duplicates).

### Tenant mutation policy

- Tenant-owned UPDATE/DELETE prefer `WHERE id = :id AND tenant_id = :tenantId`.
- Child-record deletes include `tenant_id` when the column exists.
- Cross-tenant access returns `404 NOT_FOUND` (established API semantics — no existence leak via 403).
- Worker polls multi-tenant outbox rows but posts journals only within `event.tenantId`. Outbox status updates also filter by `tenant_id`.

### Producer integrity

- `quotes.producer_id` / `servicing_producer_id` and `policies.producer_id` / `servicing_producer_id` reference `producers(id)` with `ON DELETE SET NULL`.
- Orphan refs are nulled before FK creation (migration `0013`).
- Indexes: `(tenant_id, producer_id)` on quotes and policies.

### CORS

- Environment-driven allowlist via `CORS_ORIGINS` (comma-separated).
- Development defaults to localhost Vite ports when unset.
- Production/UAT require explicit origins; `CORS_ORIGINS=*` is rejected when `NODE_ENV=production`.

### Rate limiting

- Login attempts use Redis (`REDIS_URL`) with in-memory fallback.
- Config: `LOGIN_RATE_LIMIT_MAX`, `LOGIN_RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_PREFIX`.
- Redis is coordination-only — never business/financial truth.

### Pagination / filter convention

- High-volume lists: `?page=1&pageSize=50` (max 200).
- Response shape: `{ items, meta: { page, pageSize, total, totalPages } }`.
- Optional filters remain resource-specific (`status`, `q`, `policyId`, `actor`, …).
- Configuration dropdowns are not force-paginated.

### Idempotency

- Header: `Idempotency-Key` (also allowed via CORS).
- Middleware maps header → `body.idempotencyKey` when body key is absent.
- Scope: mutation APIs that already honor domain keys (FNOL, payment, finance ingest, commission, issuance keys).
- Financial events remain unique on `(tenant_id, idempotency_key)`.
- GETs are never idempotent-keyed.

### Authorization

- Continue `{RESOURCE}:{ACTION}` only — no role-name checks.
- Audit read requires `AUDIT:VIEW`. Outbox replay requires `OUTBOX:REPLAY`.

### Error handling

- Client responses use `code` / `messageCode` / `messageKey` / safe `message`.
- Production responses must not leak SQL, stack traces, or internal paths.
- Internal logs remain detailed.

### Finance dashboard account codes

- Dashboard KPI mapping uses seeded demo COA codes (`4100`, `1200`, …) for presentation only.
- Journal posting remains driven by `accounting_rules` configuration.

## Consequences

- Safer money, concurrency, and tenant isolation without expanding business domains.
- Operators configure CORS and rate limits via environment.
- Remaining P2: configurable dashboard KPI map; full DB-side `q` search pagination; optional RLS evaluation deferred.

## Related

- ADR 010 — Transactional Outbox
- Migration `0013_phase15_platform_hardening.sql`
- `docs/36-financial-outbox.md`
