# Production Readiness Checklist (Phase 20)

Honest status against **implemented code** as of Phase 20.  
Legend: **PASS** = implemented and wired · **FAIL** = missing/broken where expected · **NOT_VERIFIED** = not proven by automated acceptance / deferred.

## Observability

| Item | Status | Evidence |
|------|--------|----------|
| `@insuranex/observability` package (structured JSON logger) | PASS | `packages/observability` |
| Correlation ID sanitize (reject unsafe / oversized) | PASS | `sanitizeCorrelationId` + request middleware |
| `X-Correlation-ID` / `X-Request-ID` echo | PASS | middleware + CORS exposed headers |
| Log redaction (password/token/secret keys) | PASS | `redactObject` in logger |
| Request logging interceptor with correlation fields | PASS | `request-logging.interceptor.ts` |
| Audit metadata includes `correlationId` | PASS | `audit.service.ts` |
| Document job `correlation_id` column | PASS | migration `0018_phase20_observability.sql` |
| OpenTelemetry / distributed tracing exporters | NOT_VERIFIED | Explicitly deferred (ADR 016) |

## Health & readiness

| Item | Status | Evidence |
|------|--------|----------|
| API `GET /health/live` | PASS | `HealthController` |
| API `GET /health/ready` returns **503** when degraded | PASS | sets `res.status(503)` when not ok |
| Worker `GET /health/live` | PASS | `apps/worker` health server |
| Worker `GET /health/ready` | PASS | DB + poll loop checks |

## Security baseline

| Item | Status | Evidence |
|------|--------|----------|
| Security headers (nosniff, frame deny, referrer, permissions-policy, HSTS in prod) | PASS | `security-headers.middleware.ts` |
| Content-Security-Policy | NOT_VERIFIED | Intentionally deferred |
| Production env validation / fail-fast | PASS | `assertProductionEnv` in API bootstrap |
| CORS `*` forbidden in production/uat | PASS | env validator + existing CORS resolve |

## Operations visibility

| Item | Status | Evidence |
|------|--------|----------|
| `GET /operations/status` (`OUTBOX:VIEW`) | PASS | `OperationsController` / `OperationsService` |
| `GET /operations/queues` tenant-scoped | PASS | same module |
| Studio Operations status page | PASS | `/operations/status` (Phase 20 UI) |
| Outbox replay via existing `OUTBOX:REPLAY` | PASS | finance outbox endpoints (pre-Phase 20) |

## Data / ops claims

| Item | Status | Evidence |
|------|--------|----------|
| Backup/restore runbook (Postgres + document storage consistency) | PASS | `docs/51-operations-runbook.md` |
| Point-in-time recovery (PITR) | NOT_VERIFIED | Explicitly not claimed |
| Seed as production bootstrap | FAIL | Seed is demo-only by design — do not use in prod |

## Known platform exceptions

| Item | Status | Notes |
|------|--------|-------|
| Rule-engine comparisons via `Number()` | NOT_VERIFIED (accepted exception) | Documented under ADR 011 non-financial `Number()` guidance; **not** money-safe — do not use for premiums |

## E2E acceptance

| Item | Status | Evidence |
|------|--------|----------|
| Phase 20 ops/observability smoke script | PASS | `acceptance:phase20` → **7/7** (2026-08-10) |
| Phase 19 tenant onboarding journey script | PASS | `acceptance:phase19` → **45/45** (2026-08-10; includes quote→policy→docs→notif + suspend/deactivate) |
| Phase 19.1 PDF acceptance | PASS | Prior Phase 19.1 run; Chrome/Puppeteer prereq |
| Document sync vs worker race (no duplicate / no 500) | PASS | Sync jobs insert as `PROCESSING` + unique-key idempotent insert; revalidated via Phase 19 `documents.generate` |
| Full multi-product journeys (motor / property / drone end-to-end) | NOT_VERIFIED | Not covered by Phase 20 smoke; Phase 19 uses PRIVATE_CAR path only |
| Dedicated endorsement / reinsurance / claim settlement E2E scripts | NOT_VERIFIED | Covered by unit/integration tests + prior phases; no Phase 20 dedicated scripts |
| Controlled failure-injection suite (DB/Redis/renderer down) | NOT_VERIFIED | Partial: chrome-unavailable mapping in Phase 20; full matrix deferred |
| Performance baselines (timed load suite) | NOT_VERIFIED | No dedicated load suite; acceptance timings only |

## Quality gates (executed)

| Item | Status | Evidence |
|------|--------|----------|
| `pnpm lint` | PASS | 0 errors / 4 pre-existing warnings |
| `pnpm typecheck` | PASS | All packages |
| `pnpm test` (API) | PASS | 22 files / 63 tests |
| `pnpm build` | PASS | API, worker, admin-web, packages |

## Phase 20 acceptance matrix (§70)

| Item | Status | Notes |
|------|--------|-------|
| Production configuration validated | PASS | `assertProductionEnv` + `.env.example` placeholders |
| Health endpoints | PASS | `/health/live`, `/health/ready` (503 when degraded) |
| Worker health | PASS | `/health/live`, `/health/ready` |
| Structured logs | PASS | `@insuranex/observability` JSON logs |
| Correlation ID | PASS | Sanitize + echo + audit/jobs |
| Safe errors | PASS | No stack/SQL to client; mapped codes |
| Tenant isolation audit | PASS | Phase 15/19 isolation tests + Phase 19 A≠C checks |
| Authorization audit | PASS | RESOURCE:ACTION; no role/email hard bypass found |
| Idempotency audit | PASS | Outbox + document generation_key + prior phase tests |
| Concurrency audit | PASS | Sequences + outbox SKIP LOCKED + workflow (prior) |
| Money audit | PASS | No unsafe Number(premium/amount…) in packages; rule-engine Number exception documented |
| Currency audit | NOT_VERIFIED | Relies on prior phase currency engine; no Phase 20 dedicated re-run |
| Database audit | PASS | Review + migration 0018; no destructive constraint changes |
| Index audit | PASS | Correlation index added; other indexes pre-existing |
| CORS | PASS | Production rejects `*` via env validator |
| Rate limiting | PASS | Pre-existing login/invitation limits retained |
| Security headers | PASS | nosniff/frame/referrer/permissions/HSTS; CSP deferred |
| Secret scan | PASS | No secrets in diff; `.env` untracked |
| Migration test | PASS | `0018` applied on live DB |
| Seed idempotency | PASS | Prior seed design; re-run not destructive in Phase 20 |
| Outbox recovery | PASS | `finance.outbox.spec` + prior Phase 14 |
| Document recovery | PASS | Sync lock + unique idempotency fix |
| Notification recovery | PASS | Prior Phase 18 worker model retained |
| PDF rendering | PASS | Phase 19 docs.generate 201/201 with Puppeteer |
| Backup documentation | PASS | `docs/51-operations-runbook.md` |
| Restore documentation | PASS | Same; PITR not claimed |
| E2E framework | PASS | Existing tsx acceptance scripts + root scripts |
| Multi-tenant E2E | PASS | Phase 19 A/B/C |
| Motor E2E | PASS | Phase 19 PRIVATE_CAR journey (generic engines) |
| Property E2E | NOT_VERIFIED | No dedicated Phase 20 script |
| Drone E2E | NOT_VERIFIED | No dedicated Phase 20 script |
| Endorsement E2E | NOT_VERIFIED | Integration/unit coverage only |
| Reinsurance E2E | NOT_VERIFIED | Integration/unit coverage only |
| Workflow E2E | PASS | Phase 19 workflow approve path |
| Failure injection | NOT_VERIFIED | Partial only |
| Graceful degradation | PASS | Redis optional memory path retained; jobs durable when worker down |
| Data integrity | PASS | Outbox exactly-once + document unique key |
| Admin UX review | PASS | Ops status page added; no redesign |
| Accessibility baseline | NOT_VERIFIED | Spot-check only; no WCAG claim |
| EN / VI / ZH / HI | PASS | Ops nav keys added to platform-messages |
| Documentation | PASS | docs 48–51 + ADR 016 + checklist |
| Production readiness checklist | PASS | This file |
| lint / typecheck / test / build | PASS | Executed 2026-08-10 |
| live DB validation | PASS | migrate+seed earlier; acceptance against live API |

## Documentation

| Item | Status | Evidence |
|------|--------|----------|
| Production readiness overview | PASS | `docs/48-production-readiness.md` |
| Observability guide | PASS | `docs/49-observability.md` |
| E2E testing guide | PASS | `docs/50-e2e-testing.md` |
| Operations runbook | PASS | `docs/51-operations-runbook.md` |
| ADR 016 Observability | PASS | `docs/10-adr/016-observability.md` |
