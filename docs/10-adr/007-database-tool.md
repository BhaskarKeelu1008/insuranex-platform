# ADR-007: Database Access Tool (Drizzle ORM)

**Status:** Accepted  
**Date:** 2026-08-08  
**Phase:** 1  
**Supersedes:** Phase 0 open question (TypeORM vs Prisma vs Drizzle)

## Context

InsuraNex requires a PostgreSQL-first data layer with:

- Controlled **JSONB** for forms, rules, rating, workflows, and dynamic risk attributes
- Strong **relational** modeling (tenancy, money, FKs, effective dates)
- Reliable **migrations** and schema evolution across many logical schemas (`iam`, `cfg`, `txn`, …)
- Explicit **transactions** for financial and configuration publish flows
- Excellent **TypeScript type safety** aligned with a strict monorepo
- Clean use from **NestJS** modular monolith and future `worker`
- Room for **reporting** / complex SQL without fighting the ORM
- Developer productivity without sacrificing SQL transparency

Phase 0 deferred the choice among TypeORM, Prisma, and Drizzle. This ADR selects one for the foundation (Phase 1 wiring only — no domain entities yet).

## Comparison

| Criterion | TypeORM | Prisma | Drizzle |
|-----------|---------|--------|---------|
| NestJS integration | First-class `@nestjs/typeorm` | Community / manual module | Manual / lightweight (fits engines) |
| Type safety | Moderate (decorators, weaker inference) | Strong generated client | Strong schema-as-TypeScript |
| PostgreSQL / JSONB | Supported; JSON queries often raw | JSON supported; complex JSONB ops awkward | First-class SQL + `jsonb` helpers |
| Migrations | Mixed history; DataSource migrations | Prisma Migrate (good DX) | `drizzle-kit` SQL migrations (transparent) |
| Transactions | Supported | Supported | Supported (explicit) |
| Relational modeling | Mature | Excellent for common graphs | Excellent; SQL-shaped |
| Reporting / complex SQL | Often drop to query builder/raw | Limited escape hatches | Natural (SQL-like API / raw) |
| Runtime weight | Heavier Active Record/Data Mapper | Query engine + generated client | Thin over `pg` / `postgres.js` |
| Schema evolution control | Decorator drift risk | `schema.prisma` single source | TS schema colocated with packages |
| Performance predictability | Variable (lazy relations) | Generally good; abstraction cost | Close to hand-written SQL |
| Fit for config-driven JSONB | Adequate | Adequate with friction | **Best fit** |

### TypeORM

Pros: Official NestJS story, mature ecosystem.  
Cons: Decorator-centric models, historically weaker end-to-end typing, easier to accumulate “magic” that fights InsuraNex’s explicit-engine style.

### Prisma

Pros: Excellent DX, migrate workflow, strong typing for CRUD.  
Cons: Schema DSL separate from application TypeScript; advanced PostgreSQL/JSONB and analytical SQL are less natural; generated client and engine add operational surface in a modular monolith that wants thin data access inside packages.

### Drizzle

Pros: Schema in TypeScript; migrations are readable SQL; JSONB and multi-schema PostgreSQL feel native; thin runtime; easy to share schema packages across `api` and `worker`; aligns with deterministic, explainable platform engineering.  
Cons: Less “batteries-included” NestJS module than TypeORM; team must wire DI explicitly (acceptable and clearer for our boundaries).

## Decision

Adopt **Drizzle ORM** + **drizzle-kit** + **node-postgres (`pg`)** as the InsuraNex database tooling standard.

Phase 1 implements only:

- Drizzle config and migration runner wiring under `database/`
- Connectivity usable by API readiness checks
- **No** insurance/domain tables or entities

## Consequences

- NestJS modules will inject a `Drizzle` / DB pool provider rather than `@InjectRepository`.
- Schema definitions will live as TypeScript (growing under `database/` and/or package-owned schema modules in later phases).
- Engineers should prefer Drizzle query API; use parameterized raw SQL for exceptional reporting cases.
- Revisit only via a superseding ADR if Drizzle proves inadequate for a concrete Phase 2+ requirement.

## Alternatives Considered

- **Prisma** — strong default for greenfield CRUD apps; weaker fit for heavy JSONB + SQL-centric reporting.
- **TypeORM** — strongest Nest “default”; weaker type/SQL transparency for this architecture.
- **Kysely** — similar philosophy to Drizzle; Drizzle chosen for migration DX (`drizzle-kit`) and schema-as-TS ergonomics.
