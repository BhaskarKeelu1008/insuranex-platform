# ADR 015 — Tenant Onboarding Orchestration Layer

## Status

Accepted (Phase 19)

## Context

InsuraNex already has dedicated engines for IAM, Experience, insurance configuration, workflows, documents, notifications, and finance. Phase 19 requires multi-tenant SaaS administration: tenant lifecycle, guided onboarding, readiness gating, invitations, and configuration export/import/clone.

Options included building onboarding logic inside each engine, creating a new microservice, or introducing an event bus (Kafka) to coordinate provisioning.

## Decision

1. Add **`@insuranex/tenant-engine`** as a thin **orchestration layer** inside the modular monolith — not a duplicate domain engine.
2. Persist orchestration state only (`tenant_onboardings`, template versions, steps, invitations, configuration package records). Domain data stays in existing engine tables.
3. Readiness checks **query** existing tables (Experience, IAM, Insurance, etc.) — no duplicated business rules.
4. Onboarding templates are configuration-driven JSON graphs with immutable published versions (same lifecycle pattern as Configuration Engine).
5. Configuration packages are **config-only** (`insuranex.config.v1`) with an explicit forbidden-field denylist.
6. Stay in **NestJS + PostgreSQL + Drizzle** — no new microservices, no Kafka, no separate provisioning worker for Phase 19.
7. RBAC remains **`RESOURCE:ACTION`** (`TENANT:*`, `ONBOARDING:*`) — no role-name checks.

## Consequences

- Studio onboarding UX can evolve by publishing new template versions without redeploying step hard-coding in React.
- Activation is gated on real domain readiness, not checkbox completion alone.
- Platform operators get dashboard metrics and clone/export without touching transactional stores.
- Tenant-engine unit tests cover lifecycle, graph validation, and package schema — integration stays in `TenantsService`.
- Each engine team continues owning domain APIs; tenant-engine only coordinates and validates.

## Alternatives rejected

| Alternative | Why rejected |
|-------------|--------------|
| Duplicate IAM / Experience setup inside tenant-engine | Violates single-owner engines; drift and double maintenance |
| Microservice for tenant provisioning | Overhead vs modular monolith; breaks Phase 1 ADR |
| Kafka / event-sourced onboarding saga | No Phase 19 requirement for async cross-service choreography; adds ops complexity |
| Transactional data in configuration packages | Breaks config/txn separation (ADR 006); PII and compliance risk |
| Hard-coded onboarding steps in admin-web | Not versionable; blocks tenant-specific templates |
| Role-name authorization (`if admin`) | Forbidden platform pattern (Phase 2 authorization) |
