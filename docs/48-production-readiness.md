# Production Readiness (Phase 20)

Phase 20 hardens InsuraNex for operated environments: observability, health probes, ops visibility, security headers, env fail-fast, and an acceptance script. It does **not** claim full production certification or multi-LOB E2E coverage.

## Checklist categories

Use `docs/production-readiness-checklist.md` as the living scorecard. Categories:

| Category | Intent |
|----------|--------|
| Observability | Structured JSON logs, correlation IDs, redaction |
| Health & readiness | API/worker liveness + dependency readiness (503 when degraded) |
| Operations visibility | Platform status / queue counts (`OUTBOX:VIEW`) |
| Security baseline | Headers (no CSP yet), CORS allowlist, env validation |
| Audit trail | `correlationId` in audit metadata |
| Async jobs | Document job `correlation_id` for cross-service tracing |
| Data ops | Backup/restore guidance (Postgres + document storage consistency) |
| E2E acceptance | Smoke scripts (Phase 20) + tenant journeys (Phase 19 / 19.1) |

## What Phase 20 delivered

- `@insuranex/observability` — structured logger, correlation sanitization, production env asserts ([ADR 016](./10-adr/016-observability.md))
- Request middleware: `X-Correlation-ID` / `X-Request-ID` sanitize + echo
- Request logging interceptor with redacted structured fields
- Audit writes include `metadata.correlationId` when present
- Document generation jobs store `correlation_id` (migration `0018`)
- API `GET /health/live` and `GET /health/ready` (503 when deps down)
- Worker `GET /health/live` and `GET /health/ready`
- Security headers middleware (**CSP deferred**)
- `GET /operations/status` and `GET /operations/queues` (`OUTBOX:VIEW`)
- Studio Operations status page (minimal)
- `acceptance:phase20` smoke script
- Document sync vs worker race fix: sync jobs insert as `PROCESSING` (locked by `api-sync`); document insert treats unique `generation_key` conflicts as idempotent success

## Known limitations

| Item | Status | Notes |
|------|--------|-------|
| Rule-engine numeric compare via `Number()` | Documented exception | ADR 011 allows non-financial control/UI numbers; rule-engine comparisons still use `Number()` — **not** money-safe. Do not use for premium/money fields. |
| Content-Security-Policy | Deferred | Admin Studio embeds styles/scripts; tune CSP per deployment after measuring breakage. |
| OpenTelemetry / APM exporters | Not yet | Structured JSON logs only (ADR 016). |
| Point-in-time recovery (PITR) | Not claimed | Backup/restore runbook covers logical dumps + document storage consistency only. |
| Full multi-product E2E | Partial | Motor/property/drone journeys remain with Phase 19 / 19.1 (+ future expansion). Phase 20 acceptance is observability/ops smoke. |
| Seed data | Demo only | Never treat `pnpm db:seed` as production bootstrap. |

## Related docs

- [49 — Observability](./49-observability.md)
- [50 — E2E testing](./50-e2e-testing.md)
- [51 — Operations runbook](./51-operations-runbook.md)
- [Production readiness checklist](./production-readiness-checklist.md)
- [ADR 011 — Platform hardening](./10-adr/011-platform-hardening.md)
- [ADR 016 — Observability](./10-adr/016-observability.md)
