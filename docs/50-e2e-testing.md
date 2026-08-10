# E2E / Acceptance Testing

InsuraNex acceptance scripts are TypeScript files under `apps/api/src/seed/`, run with `tsx` against a live stack.

## Prerequisites

1. **Infrastructure** — Postgres (+ Redis if used): `pnpm infrastructure:up` (or equivalent)
2. **Migrate** — `pnpm db:migrate`
3. **Seed** — `pnpm db:seed` (demo data only)
4. **API** — `pnpm dev:api` listening on `API_BASE_URL` (default `http://127.0.0.1:3000`)
5. **Worker** (optional for Phase 20 soft probe; required for PDF/outbox journeys) — `pnpm dev:worker` on `WORKER_HEALTH_PORT` (default `3010`)
6. **Chrome** (PDF journeys) — `pnpm docs:install-chrome` when `DOCUMENT_PDF_RENDERER=puppeteer`

Root `.env` is loaded by scripts from the monorepo root.

## Scripts

| Script | Command | Scope |
|--------|---------|--------|
| Phase 20 ops/observability smoke | `pnpm acceptance:phase20` | Health, ops status, correlation headers, optional worker probe |
| Phase 19 tenant journey | `pnpm acceptance:phase19` | SaaS onboarding, Tenant C, package denylist, readiness |
| Phase 19.1 PDF | `pnpm --filter @insuranex/api exec tsx src/seed/phase191-pdf-acceptance.ts` | Document render / Chrome path |

Equivalent direct invoke:

```bash
pnpm --filter @insuranex/api exec tsx src/seed/phase20-acceptance.ts
pnpm --filter @insuranex/api exec tsx src/seed/phase19-acceptance.ts
```

## Phase 20 coverage

`phase20-acceptance.ts` checks:

- `GET /health/live` → 200
- `GET /health/ready` → 200 preferred; 503 with degraded body acceptable if deps down
- `GET /operations/status` with `OUTBOX:VIEW` (platform, then finance tenant admin fallback)
- Correlation echo: login/call with `X-Correlation-ID`, verify response header
- Optional worker `GET /health/live` (soft pass if unreachable)
- Offline unit check for `isChromeUnavailableFailure` when importable

It does **not** run full motor / property / drone journeys — use Phase 19 + 19.1 (+ future expansion).

## Environment knobs

| Variable | Default | Use |
|----------|---------|-----|
| `API_BASE_URL` | `http://127.0.0.1:3000` | API under test |
| `WORKER_HEALTH_URL` | `http://127.0.0.1:3010/health/live` | Worker probe |
| `SEED_ADMIN_PASSWORD` | `ChangeMeDevOnly!` | Tenant admin login (matches seed) |

## Related

- [Production readiness](./48-production-readiness.md)
- [Operations runbook](./51-operations-runbook.md)
