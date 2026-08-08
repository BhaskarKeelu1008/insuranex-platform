# InsuraNex — API Architecture

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**App:** `apps/api` (NestJS modular monolith)  
**Worker:** `apps/worker` for async jobs  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [03-authorization.md](./03-authorization.md)

---

## 1. Purpose

Define how external clients and internal apps interact with InsuraNex through a **single modular API** with clean module boundaries that can later be extracted if needed.

---

## 2. Style & Conventions

| Topic | Decision |
|-------|----------|
| Style | REST/JSON primary; optional event webhooks outbound |
| Versioning | URL prefix `/api/v1` |
| Auth | Bearer token (JWT or opaque session) + tenant context |
| Tenant | `tenantId` from token (not client-supplied for authz); optional header only for platform operators |
| Errors | Problem+JSON or consistent `{ code, message, details, correlationId }` |
| Idempotency | `Idempotency-Key` on creating financial/config publish operations |
| Correlation | `X-Correlation-Id` accepted/generated; propagated to audit & worker |
| Validation | Zod or class-validator at boundary; shared schemas from `packages/shared` |
| Pagination | Cursor or limit/offset — standardize in Phase 1 (`page[size]`, `page[after]`) |

---

## 3. Security Boundary (Every Request)

```
TLS
 → Authenticate
 → Bind tenant
 → Authorize (module/action/resource)
 → Validate input
 → Execute use-case
 → Enforce field-level masking on response
 → Audit sensitive actions
 → Return
```

AI routes additionally enforce tool-level authorization inside the gateway.

---

## 4. Module Map (NestJS)

| Module | Responsibility |
|--------|----------------|
| `IdentityModule` | Auth, users, sessions, service accounts |
| `OrganizationModule` | Tenant, branches, departments, BUs |
| `AuthorizationModule` | Roles, permissions, policies, checks |
| `PlatformConfigModule` | Languages, currencies, parameters, sequences |
| `ModuleBuilderModule` | Modules, menus, screens, navigation |
| `FormModule` | Field library, forms, versions |
| `ProductModule` | LOB…Product, covers, risks |
| `ProductFactoryModule` | Journeys, import orchestration |
| `RuleModule` | Business rules versions |
| `RatingModule` | Rating plans, calculate |
| `WorkflowModule` | Definitions + runtime instances |
| `DocumentModule` | Templates, generate |
| `QuotePolicyModule` | Quote, policy, endorsement, renewal |
| `SimulatorModule` | Sandbox runs |
| `TestCenterModule` | Suites, runs, gates |
| `DeploymentModule` | Packages, promote, rollback |
| `MigrationModule` | Migration studio |
| `IntegrationModule` | Webhooks, external systems |
| `NotificationModule` | Outbound notifications |
| `ConversationModule` | Sessions, channel webhooks |
| `AiModule` | Agents, chat, tool gateway |
| `AuditModule` | Query audit trail |

Modules call **packages** for engine logic; they do not embed LOB-specific branches.

---

## 5. High-Level Resource Contracts

### 5.1 Identity & Access

| Method | Path | Notes |
|--------|------|-------|
| POST | `/api/v1/auth/login` | Issue session/token |
| POST | `/api/v1/auth/logout` | Revoke |
| GET | `/api/v1/me` | Principal + tenant memberships |
| CRUD | `/api/v1/users` | Tenant users |
| CRUD | `/api/v1/roles` | Dynamic roles |
| GET | `/api/v1/permissions` | Catalog |
| POST | `/api/v1/authz/check` | Decision helper |

### 5.2 Organization & Platform

| Path prefix | Resources |
|-------------|-----------|
| `/api/v1/tenants` | Tenant admin (platform-scoped) |
| `/api/v1/branches` | Org structure |
| `/api/v1/departments` | Org structure |
| `/api/v1/languages` | Platform config |
| `/api/v1/currencies` | Platform config |
| `/api/v1/system-parameters` | Parameters |
| `/api/v1/number-sequences` | Sequences |

### 5.3 Dynamic UI & Forms

| Path prefix | Resources |
|-------------|-----------|
| `/api/v1/modules` | Module builder |
| `/api/v1/menus` | Navigation |
| `/api/v1/fields` | Field library |
| `/api/v1/forms` | Forms + `/versions` |

### 5.4 Products & Factory

| Path prefix | Resources |
|-------------|-----------|
| `/api/v1/lobs` | LOB taxonomy |
| `/api/v1/classes` | Classes |
| `/api/v1/sub-classes` | Sub-classes |
| `/api/v1/products` | Products + versions, covers, risks |
| `/api/v1/product-factory` | Journeys, checklist |
| `/api/v1/product-factory/import` | AI import sessions |

### 5.5 Rules, Rating, Workflow, Documents

| Path prefix | Notes |
|-------------|-------|
| `/api/v1/rules` | Versions + `POST .../evaluate` |
| `/api/v1/rating-plans` | Versions + `POST .../calculate` |
| `/api/v1/workflows` | Definitions + instances `/tasks` |
| `/api/v1/documents` | Templates + `POST .../generate` |

Evaluate/calculate endpoints are **deterministic** and return explanations/traces.

### 5.6 Transactions

| Path prefix | Notes |
|-------------|-------|
| `/api/v1/quotes` | Create/update/bind |
| `/api/v1/policies` | Read/service |
| `/api/v1/endorsements` | Mid-term changes |
| `/api/v1/renewals` | Renewal issuance |

All create paths pin configuration version IDs.

### 5.7 Quality & Release

| Path prefix | Notes |
|-------------|-------|
| `/api/v1/simulator/runs` | Sandbox |
| `/api/v1/test-center` | Suites/runs |
| `/api/v1/impact-analysis` | Queries |
| `/api/v1/deployments` | Packages, apply, rollback |

### 5.8 AI & Channels

| Path prefix | Notes |
|-------------|-------|
| `/api/v1/ai/agents` | Config |
| `/api/v1/ai/chat` | Agent chat |
| `/api/v1/ai/tools` | Registry / invoke |
| `/api/v1/channels/whatsapp` | Webhook + send (via notification) |
| `/api/v1/notifications` | Outbound |

### 5.9 Audit & Integrations

| Path prefix | Notes |
|-------------|-------|
| `/api/v1/audit` | Search (authorized) |
| `/api/v1/integrations` | Systems, webhooks (no secret reveal) |
| `/api/v1/migrations` | Migration studio |

---

## 6. Worker / Async Contracts

API enqueues jobs; worker executes:

- Document generation
- Notification dispatch
- Test suite runs
- Deployment apply
- Migration dry-run/import
- Large AI extractions

Job payloads include `tenantId`, `principalId`, `correlationId`, and permission context snapshot where needed.

---

## 7. Eventing (Initial)

Start simple (Redis/queue). Domain events (examples):

- `product.version.published`
- `quote.created`
- `policy.issued`
- `approval.completed`
- `ai.tool.invoked`
- `deployment.applied`

Integration-engine may fan out to external webhooks with signed payloads.

---

## 8. Frontend Consumption

| App | API usage |
|-----|-----------|
| admin-web | Config, factory, AI admin, deploy, audit |
| operations-web | Quotes/policies, tasks, UW tools |
| customer-web | Restricted quote/buy/policy/document APIs |

Shared TypeScript types from `packages/shared`. Forms rendered via `form-engine` metadata fetched from API.

---

## 9. Data Ownership Reminder

API modules orchestrate; **engines own evaluation logic**; **PostgreSQL** stores config + txn; **object storage** for files; **secrets** never returned from integration APIs (write-only or masked).

---

## 10. Testing

- Contract tests for public DTOs
- Integration tests with authz denials
- Tenant isolation tests on representative endpoints
- Idempotency tests for bind/publish
- E2E smoke per phase exit criteria
