# InsuraNex — Development Roadmap

**Status:** Phase 4.1 Design System / Admin Studio UI complete (DB demos require local Postgres)  
**Last Updated:** 2026-08-08  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [02-configuration-engine.md](./02-configuration-engine.md), [11-experience-engine.md](./11-experience-engine.md), [12-form-engine.md](./12-form-engine.md), [09-cursor-development-rules.md](./09-cursor-development-rules.md), [10-adr/007-database-tool.md](./10-adr/007-database-tool.md), [10-adr/008-tenant-isolation.md](./10-adr/008-tenant-isolation.md), [10-adr/009-translation-storage.md](./10-adr/009-translation-storage.md)

---

## 1. Delivery Principle

**Do not build the entire system in one step.**

Complete and validate each phase before starting the next. Each phase must meet the [Definition of Done](#9-definition-of-done).

---

## 2. Phase Overview

| Phase | Name | Outcome |
|-------|------|---------|
| **0** | Architecture | Docs, ADRs, directory skeleton — **complete** |
| **1** | Repository foundation | pnpm monorepo, tooling, apps shells, CI, Docker baseline — **complete** |
| **2** | Identity / Tenant / Authorization | Login, tenants, RBAC foundation, audit — **complete** |
| **3** | Configuration engine | Versioned config artifacts, lifecycle, field library — **complete** |
| **4** | Dynamic UI / Form engine | Experience/i18n, white-label, form versions, generic renderer — **complete** |
| **5** | Insurance domain configuration | LOB → Product → Cover → Risk config APIs + Studio screens |
| **6** | Product Factory | Create/clone/template journeys, status UX, checklist |
| **7** | Rules | Deterministic rule engine + explanations |
| **8** | Rating | Deterministic rating + calculation trace |
| **9** | Workflow / Approval | Maker-checker, SLA, delegation |
| **10** | Quote / Policy | Quote→Policy→Endorsement→Renewal with version pinning |
| **11** | Simulator / Test Center | Sandbox + generated tests + publish gates |
| **12** | Product Import AI | Document/spec → draft config with human review |
| **13** | Agentic AI | Gateway, agents, tool auth, Studio/ops copilots |
| **14** | WhatsApp / Omnichannel | Channel adapters + conversation engine |
| **15** | Migration / Integrations | Migration Studio, webhooks, external systems |
| **16** | Security hardening | RLS (optional), pen-test fixes, secret hygiene, threat model |
| **17** | Production readiness | Observability, SLOs, runbooks, DR, performance |

---

## 3. Phase 0 — Architecture (THIS PHASE)

**Deliverables:**

- [x] Inspect repository (empty/new confirmed)
- [x] Initial directory structure
- [x] `/docs` architecture set (00–09)
- [x] `/docs/10-adr` initial ADRs
- [x] Root `README.md`
- [x] **No** business functionality

**Exit criteria:** Architecture docs consistent with master instruction; open questions & risks recorded; next phase recommendation clear.

---

## 4. Phase 1 — Repository Foundation (CURRENT)

**Goal:** Bootable modular monorepo with quality gates; no domain features yet.

**Includes:**

- pnpm workspaces + TypeScript strict shared base configs
- `apps/api` NestJS health module (`/health`, `/health/live`, `/health/ready`)
- `apps/admin-web` Vite React + Tailwind Studio shell
- Minimal scaffolds for `operations-web`, `customer-web`, `worker`
- ESLint, Prettier, Vitest baseline
- Docker Compose: PostgreSQL, Redis (`pnpm infrastructure:up/down`)
- CI: install → lint → typecheck → test → build
- Drizzle ORM foundation ([ADR-007](./10-adr/007-database-tool.md)) — connectivity only, no domain tables
- `@insuranex/shared` + `@insuranex/ui` stubs; engine packages scaffolded

**Excludes:** Full auth, products, AI, domain modules/tables.

**Exit criteria:** `pnpm install`, lint, typecheck, test, build; API health; web shells start; Postgres/Redis via Compose.

**Phase gate:** Do not start Phase 2 until Phase 1 is validated and explicitly approved.

---

## 5. Phase Summaries (2–17)

### Phase 2 — Identity / Tenant / Authorization

Tenants, users, roles, permissions catalog, authn, `authorize()` engine MVP, data scope skeleton, audit for IAM changes. **No** `if (role === "admin")`.

### Phase 3 — Configuration Engine

Artifact registry, versions, effective dates, lifecycle transitions, dependency manifest MVP, export/import package without secrets.

### Phase 4 — Dynamic UI / Form Engine

Experience Engine (locale, translations, formatting, theme/white-label), Form Engine (schema, conditions, validation, React renderer), Studio Experience + Form Builder/Preview. Reuses Configuration Engine versioning for forms.

### Phase 5 — Insurance Domain Configuration

LOB/Class/Sub-Class/Product/Cover/Risk configuration; bind fields/forms; Studio navigation under Insurance Products.

### Phase 6 — Product Factory

Wizard flows: blank/template/clone; status model; checklist gates; lineage on clone.

### Phase 7 — Rules

Condition/action engine, scopes, versions, evaluate API with explanations; draft-only AI later.

### Phase 8 — Rating

Base/factors/loadings/discounts/tax hooks, calculate API with trace; versions & effective dates.

### Phase 9 — Workflow / Approval

Definitions, sequential/parallel, thresholds, tasks, delegation, SLA timers (worker), maker-checker for publish.

### Phase 10 — Quote / Policy

Transactional flows pinning config versions; operations-web MVP; reproducibility tests.

### Phase 11 — Simulator / Test Center

Sandbox runs; generated tests; optional blocking gate on publish.

### Phase 12 — Product Import AI

Upload → extract → map → draft; confidence UI; never auto-publish.

### Phase 13 — Agentic AI

Model gateway; agent catalog; tool registry; authz+audit on tools; copilots in Studio/ops.

### Phase 14 — Reliable Financial Outbox

Transactional financial outbox on `financial_events`; worker processing; retry/DEAD/replay; financial idempotency.

### Phase 15 — Platform Hardening

Money safety; sequence concurrency; tenant mutation audit; producer FK/index; CORS allowlist; Redis login rate limit; pagination; Idempotency-Key; audit read API; index hardening. **No new insurance domains.**

### Phase 16 — Production Document Engine + Template CMS

Generic document templates/versions, safe variables, HTML→PDF renderer, local/S3 storage, durable document jobs (not financial outbox), Studio CMS, policy/endorsement integration. **No Renewal / Portal / WhatsApp.**

### Phase 17 — Generic Configuration-Driven Workflow Engine

Workflow definitions/versions, state machine, tasks, assignment, sequential/parallel approvals, SLA/escalation/delegation foundations, Studio builder + task inbox. **No Notification Engine / Renewal / Portal.**

### Phase 18 — Notification Engine (deferred)

Notification delivery channels and templates. Workflow emits events through an abstraction only until then.

<!-- Historical roadmap labels retained; delivery order uses Phases 14–16 as implemented. -->

---

## 6. Cross-Cutting Work (Every Phase)

- Tenant isolation verification
- Authorization on new endpoints
- Audit where applicable
- Unit (+ integration/E2E as applicable) tests
- Lint + typecheck green
- Documentation updates
- ADR if architecture decision changes

---

## 7. Dependency Graph (Simplified)

```
0 → 1 → 2 → 3 → 4 → 5 → 6
                 ↘ 7 → 8 → 9 → 10 → 11
            6/11 → 12
         2+10+engines → 13 → 14
         3+10 → 15
         all → 16 → 17
```

Rules (7) and Rating (8) can start after Form/Product config (4–5) exist enough to reference field codes. Workflow (9) should exist before production publish gates harden in Factory (6) completion.

---

## 8. Explicit Stop Rule

After Phase 3:

> **STOP. Do not start Phase 5 until explicitly instructed.**

---

## 9. Definition of Done

A feature is **not** complete until:

- Backend implemented
- Frontend implemented where required
- Database migration implemented
- Validation implemented
- Authorization implemented
- Tenant isolation verified
- Audit implemented where applicable
- Unit tests added
- Integration tests added where applicable
- E2E tests added where applicable
- Lint passes
- Type checking passes
- Tests pass
- Documentation updated
