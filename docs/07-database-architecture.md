# InsuraNex — Database Architecture

**Status:** Phase 0 Architecture  
**Last Updated:** 2026-08-08  
**Related:** [00-master-architecture.md](./00-master-architecture.md), [02-configuration-engine.md](./02-configuration-engine.md)

---

## 1. Purpose

Define how InsuraNex persists **configuration**, **transactions**, and **audit** data with:

- Strong multi-tenant isolation
- Versioning & effective dating
- Controlled use of JSONB for dynamic configuration
- Reproducibility of historical transactions
- Room to grow without LOB-specific schemas-as-applications

---

## 2. Technology

| Component | Choice |
|-----------|--------|
| Primary DB | PostgreSQL |
| Cache / queues | Redis |
| Files | S3-compatible object storage |
| Migrations | **Drizzle ORM** + drizzle-kit SQL migrations under `database/migrations` ([ADR-007](./10-adr/007-database-tool.md)) |
| Seeds | `database/seeds` — permission catalog, demo tenant (non-prod) |

---

## 3. Logical Data Stores

| Store | Contents | Characteristics |
|-------|----------|-----------------|
| Configuration | Products, forms, rules, rating, workflows, modules, AI defs | Versioned; soft immutability after publish |
| Master / Party | Parties, customers, intermediaries, users | Mutable with audit |
| Transaction | Quotes, policies, endorsements, renewals, claims, payments | Append-heavy; pin config versions |
| Runtime | Workflow instances, conversation sessions | Mutable state machines |
| Audit | Auth, config changes, AI tools, publishes | Append-only |
| Secrets | Credentials | **Not** in normal config tables as plaintext; vault/KMS/encrypted column with restricted access |

Physically these may share one PostgreSQL cluster with clear schema namespaces.

---

## 4. Schema Namespaces (Recommended)

```
iam          — identity, roles, permissions, policies
org          — tenants, branches, departments
cfg          — config artifacts, versions, deployments
product      — LOB, class, product, cover, risk bindings
form         — fields, forms, form versions
rule         — rules & versions
rating       — rating plans & versions
workflow     — definitions & instances
txn          — quotes, policies, endorsements, renewals
party        — parties, customers, intermediaries
doc          — document metadata
notify       — notification outbox
convo        — conversations
ai           — agent config, tool registry, import sessions
audit        — audit_events
integ        — integration endpoints (secret refs only)
migrate      — migration jobs & mapping sessions
```

Exact tooling may collapse some schemas early; **logical separation remains mandatory**.

---

## 5. Tenant Isolation Pattern

Every tenant-owned table includes:

```sql
tenant_id UUID NOT NULL
```

Rules:

- Composite uniqueness often `(tenant_id, code)`
- All repositories **must** filter by `tenant_id`
- Optional future: PostgreSQL Row Level Security (RLS) as defense-in-depth (ADR later)
- Platform operators use explicit elevated path — never “null tenant means all”

Indexes: leading `tenant_id` on hot paths.

---

## 6. Versioning Pattern

Canonical version table shape (conceptual):

```
id
tenant_id
artifact_id
version_number
status
effective_from
effective_to
checksum
payload JSONB
created_at, created_by
approved_at, approved_by
supersedes_version_id
```

Published rows are immutable at the application layer (DB triggers optional later).

---

## 7. JSONB Strategy (Controlled)

### Use JSONB for

- Form layouts (sections, ordering, visibility expressions)
- Rule ASTs / condition trees
- Rating formulas & factor tables
- Workflow graphs
- Product extension attributes
- Dynamic risk instance data on quotes/policies (**in addition to** indexed core columns)
- AI extraction candidates & confidence maps

### Do NOT use JSONB alone for

- `tenant_id`, status, money totals, currency, critical FKs, effective dates
- Permission codes and role assignments (relational)
- Anything required for frequent relational joins without extracted columns

### Discipline

- Zod/JSON Schema validation before write
- Documented JSON shapes per artifact type in `database/schemas` or package types
- Version the JSON schema alongside artifact versions when breaking

---

## 8. Transaction Pinning

Example quote/policy columns (conceptual):

```
product_id
product_version_id
form_version_id
rating_version_id
rule_version_ids UUID[] / join table
workflow_version_id
config_snapshot JSONB      -- optional denormalized pin for reproducibility
premium_total + currency
calculation_trace JSONB    -- rating explanation
rule_explanation JSONB
```

Historical reproduction loads **pinned** versions, not “latest published”.

---

## 9. Audit Table (Append-Only)

Conceptual fields:

| Field | Purpose |
|-------|---------|
| `id` | Event id |
| `tenant_id` | Isolation |
| `actor_type` / `actor_id` | User, service, agent |
| `action` | Stable action code |
| `entity_type` / `entity_id` | Subject |
| `timestamp` | UTC |
| `before` / `after` | JSONB diffs |
| `reason` | Optional |
| `source` / `channel` | web, whatsapp, api, ai |
| `correlation_id` | Trace |
| `ip` / `user_agent` | Optional |

No updates/deletes from application APIs.

---

## 10. Object Storage Layout

```
s3://{bucket}/{tenant_id}/imports/{session_id}/...
s3://{bucket}/{tenant_id}/documents/{policy_id}/...
s3://{bucket}/{tenant_id}/migrations/{job_id}/...
```

DB stores metadata + URI; not file bytes.

---

## 11. Migrations & Seeds

| Path | Purpose |
|------|---------|
| `database/migrations` | Ordered schema changes |
| `database/seeds` | Permission catalog, base LOVs, platform templates |
| `database/schemas` | JSON schema documents for JSONB payloads |

CI must apply migrations cleanly from empty database.

---

## 12. Performance & Indexing Guidelines

- Index `(tenant_id, …)` for list endpoints
- GIN indexes on JSONB **only** for proven query paths
- Separate hot transaction tables from bulky audit if volume requires (partition by time later)
- Avoid unbounded `SELECT *` of large JSONB in list APIs — use projections

---

## 13. Security Implications

- Encryption at rest (cloud disk / TDE as deployed)
- Secrets: envelope encryption; never in deployment packages
- Backups include tenant isolation awareness for restore drills
- PII minimization in AI-related tables; retention policies TBD Phase 16

---

## 14. What Phase 1 Will Implement

Phase 1 foundation focuses on repo tooling + minimal schema for health — **not** full product model.

Phase 2 introduces `iam` / `org` schemas.  
Phase 3 introduces `cfg`.  
Subsequent phases add domain schemas per roadmap.

Do not create the entire physical schema in one migration dump during early phases; grow deliberately with each phase’s Definition of Done.
