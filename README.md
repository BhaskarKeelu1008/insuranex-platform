# InsuraNex Platform

AI-native, configuration-driven **General Insurance** SaaS — an **Insurance Operating Platform and Product Factory**.

Insurers will configure organization, identity, forms, products, rules, rating, and workflows; simulate and test; promote DEV → UAT → PROD; then operate Quote → Policy → Endorsement → Renewal. Agentic AI assists through **authorized tools** only. Deterministic engines remain the source of truth for premium, permissions, and financial decisions.

---

## Current status

**Phase 13 — Distribution / Producer / Commission** is implemented on top of Phases 0–12.

- Distribution channels, producers, hierarchy, appointments, licenses, eligibility
- `@insuranex/commission-engine` — rule matching, basis/tiers/splits, idempotent transactions
- Commission statements, payables, finance event integration (`COMMISSION_*`)
- Admin Studio UI: Distribution + Commission nav, policy commission summary
- Docs: [docs/33-distribution-domain.md](./docs/33-distribution-domain.md), [docs/34-commission-engine.md](./docs/34-commission-engine.md), [docs/35-producer-lifecycle.md](./docs/35-producer-lifecycle.md)

**Phase 12 — Finance / Accounting / General Ledger** is complete (docs 30–32).

**Phase 11 — Claims Settlement + Payment Engine** is complete (docs 27–29).

**Not started:** Renewal, Customer Portal, WhatsApp, bank commission payments, bank integration / reconciliation.

### Local security bootstrap (dev only)

```bash
pnpm infrastructure:up
pnpm db:migrate
pnpm db:seed
pnpm dev:api
pnpm dev:admin
```

| Tenant | Code | Email | Theme / currency |
|--------|------|-------|------------------|
| A | `dev` | `admin@insuranex.local` | Theme A / USD / en-US |
| B | `devb` | `admin@tenant-b.local` | Theme B / VND / vi-VN |

Password: `SEED_ADMIN_PASSWORD` (default `ChangeMeDevOnly!`). Set `JWT_SECRET` from `.env.example`.

---



## Architecture overview

Modular monolith (pnpm workspaces):


| Area                  | Location                                                              |
| --------------------- | --------------------------------------------------------------------- |
| InsuraNex Studio      | `apps/admin-web`                                                      |
| Operations UI         | `apps/operations-web`                                                 |
| Customer UI           | `apps/customer-web`                                                   |
| API                   | `apps/api` (NestJS)                                                   |
| Worker                | `apps/worker`                                                         |
| Engines / shared libs | `packages/*`                                                          |
| DB tooling            | `database/` (Drizzle — [ADR-007](./docs/10-adr/007-database-tool.md)) |
| Local infra           | `infrastructure/docker-compose.yml`                                   |
| Docs / ADRs           | `docs/`                                                               |


Principles: configuration over hard-coded LOB logic; config ≠ transactions; versioned behavior; authorization engine; AI via tools only. See [docs/00-master-architecture.md](./docs/00-master-architecture.md).

---



## Prerequisites

- Node.js **20+**
- [pnpm](https://pnpm.io/) **10+** (`corepack enable` recommended)
- Docker / Docker Compose (for PostgreSQL + Redis)

---



## Installation

```bash
pnpm install
cp .env.example .env
```

---



## Environment setup

Edit `.env` from `.env.example`. Phase 1 variables:


| Variable       | Purpose                      |
| -------------- | ---------------------------- |
| `NODE_ENV`     | Runtime environment          |
| `PORT`         | API port (default `3000`)    |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL`    | Redis connection string      |
| `POSTGRES_*`   | Compose credentials / ports  |


Never commit real secrets. `.env` is gitignored.

Optional for admin-web API probe: `VITE_API_URL` (defaults to `http://localhost:3000`).

---



## Local infrastructure

```bash
pnpm infrastructure:up
pnpm infrastructure:down
```

Equivalent:

```bash
docker compose -f infrastructure/docker-compose.yml --env-file .env up -d
docker compose -f infrastructure/docker-compose.yml --env-file .env down
```

Starts **PostgreSQL** and **Redis** only (no app containers in Phase 1).

---



## Development commands

```bash
# API (NestJS) — http://localhost:3000
pnpm dev:api

# InsuraNex Studio shell — http://localhost:5173
pnpm dev:admin

# Operations shell — http://localhost:5174
pnpm dev:operations

# Customer shell — http://localhost:5175
pnpm dev:customer

# Worker bootstrap
pnpm dev:worker
```

Health endpoints:

- `GET /health`
- `GET /health/live`
- `GET /health/ready`

---



## Quality / test / build

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format
```

Database tooling (no domain migrations in Phase 1):

```bash
pnpm db:generate
pnpm db:migrate
```

---



## Repository structure

```text
insuranex-platform/
├── apps/
│   ├── admin-web/
│   ├── operations-web/
│   ├── customer-web/
│   ├── api/
│   └── worker/
├── packages/           # shared, ui, engines (scaffolds)
├── database/           # Drizzle client + migration runner
├── infrastructure/     # docker-compose.yml
├── tests/              # reserved for cross-cutting suites
├── docs/               # architecture + ADRs
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

---



## Documentation


| Document                                                                     | Description                   |
| ---------------------------------------------------------------------------- | ----------------------------- |
| [docs/00-master-architecture.md](./docs/00-master-architecture.md)           | System architecture           |
| [docs/08-development-roadmap.md](./docs/08-development-roadmap.md)           | Phased roadmap                |
| [docs/09-cursor-development-rules.md](./docs/09-cursor-development-rules.md) | Cursor/engineering rules      |
| [docs/10-adr/](./docs/10-adr/)                                               | Architecture Decision Records |


---



## License

Proprietary — InsuraNex. All rights reserved unless otherwise stated.