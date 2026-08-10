# ADR Index

Architecture Decision Records for InsuraNex.

| ADR | Title | Status |
|-----|-------|--------|
| [001](./001-modular-monolith-pnpm.md) | Modular monolith with pnpm workspaces | Accepted |
| [002](./002-nestjs-api.md) | NestJS for the API application | Accepted |
| [003](./003-frontend-stack.md) | React + Vite + Tailwind + RHF + Zod | Accepted |
| [004](./004-postgresql-jsonb.md) | PostgreSQL with controlled JSONB | Accepted |
| [005](./005-ai-tool-boundary.md) | Model-agnostic AI gateway with mandatory tools | Accepted |
| [006](./006-config-txn-separation.md) | Configuration and transaction separation | Accepted |
| [007](./007-database-tool.md) | Database access tool (Drizzle ORM) | Accepted |
| [008](./008-tenant-isolation.md) | Tenant isolation (app-level first; RLS later) | Accepted |
| [009](./009-translation-storage.md) | Translation storage | Accepted |
| [010](./010-transactional-outbox.md) | Transactional outbox for financial events | Accepted |
| [011](./011-platform-hardening.md) | Platform hardening (money, tenant, CORS, rate limit) | Accepted |
| [012](./012-document-engine.md) | Production document engine + template CMS | Accepted |
| [013](./013-workflow-engine.md) | Generic configuration-driven workflow engine | Accepted |
| [014](./014-notification-engine.md) | Notification engine | Accepted |
| [015](./015-tenant-onboarding.md) | Tenant onboarding orchestration layer | Accepted |
| [016](./016-observability.md) | Observability package (structured JSON logs) | Accepted |

New ADRs must be numbered monotonically and linked here.
