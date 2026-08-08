# InsuraNex — Master Architecture

**Status:** Approved for Phase 0 (Architecture Preparation)  
**Last Updated:** 2026-08-08  
**Scope:** Platform-wide architecture. No business functionality is implemented in this phase.

---

## 1. Vision

InsuraNex is an **AI-Native Insurance Operating Platform and Insurance Product Factory**.

It is **not** a hard-coded General Insurance application with separate implementations per LOB (Motor, Property, Marine, etc.). It is a **configuration-driven platform** where:

1. Organization, identity, languages, and currencies are configured.
2. Modules, menus, forms, and fields are dynamically defined.
3. Products are assembled from reusable canonical concepts (LOB → Class → Sub-Class → Product → Cover → Risk).
4. Rules, rating, workflows, documents, and channels are versioned configuration.
5. Deterministic engines execute runtime behavior.
6. Agentic AI understands, recommends, drafts, explains, and orchestrates — never as the authoritative source for premium, permissions, regulatory decisions, or financial calculations.

**Primary differentiator:** Bring an existing product specification → AI understands it → reuse existing configuration → create missing configuration → test → UAT → approve → publish with minimum development effort.

---

## 2. Non-Negotiable Principles

| Principle | Rule |
|-----------|------|
| Configuration over hard-coded product logic | No LOB-specific React pages or backend product implementations |
| Canonical fields | Reuse semantic fields (`coverage.sumInsured`); do not invent LOB-prefixed duplicates without semantic need |
| Config ≠ Transactions | Configuration defines behavior; transactions record what happened, pinned to config versions |
| Version everything important | Products, forms, rules, rating, workflows, documents — never destructively overwrite production |
| Deterministic engines are source of truth | AI drafts/recommends; engines decide |
| AI has no unrestricted DB access | Agents use explicit, authorized tools only |
| Authorization engine, not role strings | Never `if (role === "admin")` as the access model |
| Modular monolith first | Clean package boundaries; extract services later only if required |

---

## 3. System Context

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         External Actors                                  │
│  Insurer Admins │ Underwriters │ Ops │ Customers │ Intermediaries │ APIs │
└────────────┬────────────────┬────────────┬───────────────┬──────────────┘
             │                │            │               │
     ┌───────▼──────┐  ┌──────▼─────┐ ┌───▼────┐  ┌───────▼────────┐
     │ InsuraNex    │  │ Operations │ │Customer│  │ Channels        │
     │ Studio       │  │ Web        │ │ Web    │  │ WhatsApp/Email/ │
     │ (admin-web)  │  │            │ │        │  │ SMS/API         │
     └───────┬──────┘  └──────┬─────┘ └───┬────┘  └───────┬────────┘
             │                │           │               │
             └────────────────┴─────┬─────┴───────────────┘
                                    │
                          ┌─────────▼─────────┐
                          │   API (NestJS)    │
                          │  Modular Monolith │
                          └─────────┬─────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              │                     │                     │
     ┌────────▼────────┐  ┌─────────▼────────┐  ┌────────▼────────┐
     │ PostgreSQL      │  │ Redis            │  │ Object Storage  │
     │ (config + txn)  │  │ (cache/queue)    │  │ (S3-compatible) │
     └─────────────────┘  └────────┬─────────┘  └─────────────────┘
                                   │
                          ┌────────▼────────┐
                          │ Worker          │
                          │ (jobs/events)   │
                          └─────────────────┘
```

---

## 4. Applications

| App | Purpose | Audience |
|-----|---------|----------|
| `apps/admin-web` | **InsuraNex Studio** — configuration, product factory, AI admin, deployment | Platform/tenant admins, product designers |
| `apps/operations-web` | Quote, policy, endorsement, renewal, claims ops, approvals | Underwriters, ops, claims |
| `apps/customer-web` | Customer self-service (quote, buy, view policy, documents) | End customers |
| `apps/api` | Modular NestJS API — auth, config, engines, transactions, AI gateway | All clients |
| `apps/worker` | Async jobs: documents, notifications, migrations, test runs, deployments | Background |

---

## 5. Package Map (Boundaries & Responsibilities)

| Package | Responsibility | Owns Data | Must NOT |
|---------|----------------|-----------|----------|
| `shared` | Types, Zod schemas, constants, error codes, IDs | None | Business logic |
| `ui` | Design system, shared React components | None | Domain rules |
| `config-engine` | Config entities, versions, effective dates, deployment packages | Config metadata | Transaction writes |
| `authorization` | RBAC/ABAC, scopes, field/record permissions, AI tool auth | Authz policies | Product rating |
| `form-engine` | Metadata-driven form render/validate (shared FE/BE contracts) | Form definitions (via config) | Hard-coded LOB forms |
| `product-engine` | LOB/Class/Product/Cover/Risk assembly & product versions | Product config | Premium math |
| `rule-engine` | Deterministic eligibility/validation/business rules + explanations | Rule versions | Silent AI activation |
| `rating-engine` | Deterministic premium/tax/fee with calculation trace | Rating plans | Non-deterministic AI pricing |
| `workflow-engine` | Approvals, SLA, delegation, maker-checker | Workflow definitions & instances | Channel-specific logic |
| `document-engine` | Templates, generation rules, rendering | Document templates | Payment |
| `notification-engine` | Outbound notifications across channels | Notification templates/jobs | Business decisions |
| `conversation-engine` | Channel-agnostic conversation state & turns | Conversation sessions | Premium calculation |
| `ai-engine` | Model-agnostic gateway, prompts, guardrails | Prompt/agent config | Direct DB queries |
| `agent-sdk` | Tool definitions, schemas, permission metadata | Tool registry | Unrestricted tools |
| `integration-engine` | APIs, webhooks, credentials, event publishers | Integration configs (no secrets in config packages) | Embedding secrets in exports |

**Dependency direction (allowed):**

```
apps → packages
engines may depend on: shared, authorization (for checks), config-engine (to resolve versions)
ai-engine → agent-sdk → explicit tool adapters → domain engines
conversation-engine → domain engines (via tools/services), notification-engine
NEVER: domain engines → ai-engine for authoritative decisions
```

---

## 6. Layered Runtime Architecture

```
┌──────────────────────────────────────────────────────────┐
│ Presentation (admin-web / operations-web / customer-web) │
├──────────────────────────────────────────────────────────┤
│ API Gateway / Controllers / DTOs                         │
├──────────────────────────────────────────────────────────┤
│ Security Pipeline                                        │
│ AuthN → Tenant → User → Role → Permission → Module/Action│
│ → Field/Record → Data Scope → Policy Conditions          │
│ → Workflow Approval → AI Tool Auth → Audit               │
├──────────────────────────────────────────────────────────┤
│ Application Services (use-cases)                         │
├──────────────────────────────────────────────────────────┤
│ Domain Engines                                           │
│ Product │ Form │ Rule │ Rating │ Workflow │ Document     │
├──────────────────────────────────────────────────────────┤
│ Configuration Store │ Transaction Store │ Audit Store    │
└──────────────────────────────────────────────────────────┘
```

---

## 7. Configuration vs Transaction Separation

### Configuration (behavior)

Defines how the system behaves: products, forms, rules, rating, workflows, documents, modules, permissions policies (as config), AI agent definitions.

- Versioned
- Effective-dated
- Deployed DEV → UAT → PROD
- Never silently overwritten in production

### Transactions (facts)

Record what happened: quotes, policies, endorsements, renewals, claims, payments, approvals executed, documents issued, conversations, AI tool call audits.

- Immutable or append-only where financial/regulatory
- **Must pin** `productVersionId`, `formVersionId`, `ruleVersionSet`, `ratingVersionId`, `workflowVersionId` (as applicable)
- Historical reproduction uses pinned versions, not “latest”

---

## 8. Configuration Lifecycle

```
DRAFT → VALIDATION → SIMULATION → TESTING → UAT → APPROVAL → PUBLISHED → SUPERSEDED / RETIRED
```

Deployment environments:

```
DEV → UAT → PROD
```

Capabilities required:

- Export / import packages
- Dependency validation
- Diff & conflict detection
- Maker-checker approval
- Publish & rollback
- Secrets excluded from config packages

---

## 9. Tenant Isolation

| Layer | Mechanism |
|-------|-----------|
| Authentication | User belongs to tenant(s); JWT/session carries `tenantId` |
| Database | Row-level `tenant_id` on all tenant-owned tables; mandatory filter in repositories |
| Authorization | Permissions and scopes evaluated within tenant |
| Storage | Tenant-prefixed object keys |
| Cache/Queue | Tenant-aware keys and job payloads |
| AI | Tools receive tenant context; no cross-tenant tool invocation |
| Audit | Every audit record includes `tenantId` |

Cross-tenant access is forbidden except for explicitly designed platform-operator (super-tenant) capabilities, themselves authorized and audited.

---

## 10. Security Boundaries

1. **Authentication** — identity proof
2. **Tenant binding** — request scoped to tenant
3. **RBAC** — roles → permissions → module/actions
4. **Fine-grained** — field-level, record-level
5. **Data scope** — branch, department, book of business, intermediary portfolio
6. **ABAC / policy conditions** — attribute-based constraints
7. **Workflow approval** — maker-checker for sensitive actions
8. **AI tool authorization** — each tool declares required permission + optional approval
9. **Audit** — before/after, correlation ID, channel/source

Service accounts and API clients use the same authorization engine with client credentials / scoped tokens.

---

## 11. AI Boundaries

| AI May | AI Must Not |
|--------|-------------|
| Understand product specs | Be source of truth for premium |
| Recommend / draft config | Silently activate rules or publish |
| Map fields with confidence scores | Have unrestricted database access |
| Explain engine outputs | Bypass authorization |
| Orchestrate multi-step flows via tools | Make regulatory decisions alone |
| Generate test case drafts | Skip maker-checker where required |

All agent actions go through **tools** defined in `agent-sdk` with input/output schemas, permissions, audit, and optional approval gates.

---

## 12. High-Level API Surface (Summary)

See [06-api-architecture.md](./06-api-architecture.md) for detail.

| Area | Example resources |
|------|-------------------|
| Identity | `/auth`, `/users`, `/roles`, `/permissions` |
| Organization | `/tenants`, `/branches`, `/departments` |
| Platform config | `/languages`, `/currencies`, `/parameters`, `/sequences` |
| Module/Form | `/modules`, `/menus`, `/fields`, `/forms` |
| Product | `/lobs`, `/products`, `/covers`, `/risks`, `/product-versions` |
| Rules / Rating / Workflow | `/rules`, `/rating-plans`, `/workflows` |
| Transactions | `/quotes`, `/policies`, `/endorsements`, `/renewals` |
| Factory | `/simulator`, `/test-center`, `/import`, `/deployments` |
| AI | `/ai/agents`, `/ai/chat`, `/ai/tools` (invoke via gateway) |
| Channels | `/channels/whatsapp`, `/notifications` |
| Audit | `/audit` |

All APIs are tenant-scoped and permission-checked.

---

## 13. Technology Decisions (Baseline)

| Concern | Choice | ADR |
|---------|--------|-----|
| Monorepo / packages | pnpm workspaces | [ADR-001](./10-adr/001-modular-monolith-pnpm.md) |
| API framework | NestJS (modular TypeScript) | [ADR-002](./10-adr/002-nestjs-api.md) |
| Frontend | React + Vite + TypeScript + Tailwind + RHF + Zod | [ADR-003](./10-adr/003-frontend-stack.md) |
| Database | PostgreSQL + controlled JSONB | [ADR-004](./10-adr/004-postgresql-jsonb.md) |
| AI | Model-agnostic gateway + tool-calling agents | [ADR-005](./10-adr/005-ai-tool-boundary.md) |

Supporting: Redis, S3-compatible storage, message/event infrastructure, Docker, ESLint, Prettier, TypeScript strict mode.

---

## 14. Data Ownership Summary

| Domain | Owner package / module | Store |
|--------|------------------------|-------|
| Tenants, org structure | API identity/org module | PostgreSQL |
| Users, roles, permissions | `authorization` + identity | PostgreSQL |
| Field library, forms, modules | `config-engine` / `form-engine` | PostgreSQL |
| Products, covers, risks | `product-engine` | PostgreSQL |
| Rules | `rule-engine` | PostgreSQL |
| Rating | `rating-engine` | PostgreSQL |
| Workflows | `workflow-engine` | PostgreSQL (def + instances) |
| Quotes/Policies | API policy module | PostgreSQL (transactions) |
| Documents | `document-engine` | PostgreSQL + object storage |
| Conversations | `conversation-engine` | PostgreSQL |
| Audit | API audit module | PostgreSQL (append-only) |
| Secrets/credentials | `integration-engine` + secret store | Secret manager / encrypted vault — **not** in config export packages |

---

## 15. Related Documents

| Doc | Topic |
|-----|-------|
| [01-domain-model.md](./01-domain-model.md) | Canonical insurance & party model |
| [02-configuration-engine.md](./02-configuration-engine.md) | Config lifecycle & versioning |
| [03-authorization.md](./03-authorization.md) | AuthZ architecture |
| [04-product-factory.md](./04-product-factory.md) | Product factory flow |
| [05-ai-agent-architecture.md](./05-ai-agent-architecture.md) | Agents & tools |
| [06-api-architecture.md](./06-api-architecture.md) | API contracts |
| [07-database-architecture.md](./07-database-architecture.md) | Schema strategy |
| [08-development-roadmap.md](./08-development-roadmap.md) | Phased delivery |
| [09-cursor-development-rules.md](./09-cursor-development-rules.md) | Engineering rules for Cursor |
| [10-adr/](./10-adr/) | Architecture Decision Records |

---

## 16. Explicit Non-Goals (Phase 0)

- Implementing apps, packages, or database migrations
- Choosing a specific LLM vendor as a hard dependency beyond the gateway abstraction
- Microservices split
- LOB-specific UIs or services
